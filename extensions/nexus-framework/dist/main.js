"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.methods = void 0;
exports.load = load;
exports.unload = unload;
const fs_1 = require("fs");
const path_1 = require("path");
const PACKAGE_NAME = 'nexus-framework';
const COMPONENT_NAME = 'NexusSettings';
const LEGACY_COMPONENT_NAME = 'SceneResolution';
const SCENE_SETTINGS_PATH = 'settings/v2/packages/scene.json';
const BUILD_TAG = '2026-05-06-edit-mode-orientation-sync';
const DEBUG = false;
const I18N_DEBUG = false;
const SCENE_SAVE_MESSAGE = 'save-scene';
const DEFAULT_EDITOR_LANGUAGE = 'zh_CN';
const EDITOR_LANGUAGE_PROFILE_KEY = 'i18n.editorLanguage';
const I18N_LANGUAGES_PROFILE_KEY = 'i18n.languages';
const I18N_SPRITE_EXTENSIONS = ['.png', '.jpg', '.jpeg', '.webp'];
const I18N_SPINE_EXTENSIONS = ['.skel', '.json'];
const I18N_DRAGON_BONES_ASSET_EXTENSIONS = ['.json'];
const I18N_DRAGON_BONES_ATLAS_EXTENSIONS = ['.json', '.atlas'];
const LANDSCAPE = {
    fitWidth: false,
    fitHeight: true,
    width: 1334,
    height: 750,
};
const PORTRAIT = {
    fitWidth: true,
    fitHeight: false,
    width: 750,
    height: 1334,
};
let syncTimer;
let currentSceneUuid;
let lastAppliedResolutionKey;
let currentNexusSettings = {
    bundleName: '',
    editorLanguage: DEFAULT_EDITOR_LANGUAGE,
    orientation: 0,
};
let currentI18nLanguages = [DEFAULT_EDITOR_LANGUAGE];
let i18nRevision = 0;
function logStep(step, ...args) {
    if (!DEBUG)
        return;
    console.log(`[${PACKAGE_NAME}][debug] ${step}`, ...args);
}
function logI18nStep(step, ...args) {
    if (!I18N_DEBUG)
        return;
    console.log(`[${PACKAGE_NAME}][i18n] ${step}`, ...args);
}
function resolutionKey(resolution) {
    return `${resolution.width}x${resolution.height}:${resolution.fitWidth ? 1 : 0}:${resolution.fitHeight ? 1 : 0}`;
}
async function softReloadScene(reason) {
    try {
        await Editor.Message.request('scene', 'soft-reload');
    }
    catch (error) {
        console.warn(`[${PACKAGE_NAME}] Failed to refresh scene:`, error);
    }
}
async function refreshDesignResolutionInScene(resolution, reason) {
    try {
        await Editor.Message.request('scene', 'execute-scene-script', {
            name: PACKAGE_NAME,
            method: 'refreshDesignResolution',
            args: [resolution],
        });
    }
    catch (error) {
        console.warn(`[${PACKAGE_NAME}] Failed to refresh design resolution, fallback to scene reload:`, error);
        await softReloadScene(reason);
    }
}
async function refreshI18nComponentsInScene() {
    try {
        const language = currentNexusSettings.editorLanguage || DEFAULT_EDITOR_LANGUAGE;
        const bundleName = currentNexusSettings.bundleName || '';
        logI18nStep('refresh-scene:start', { bundleName, language });
        const translations = readI18nFile(bundleName, language);
        logI18nStep('refresh-scene:translations-ready', {
            bundleName,
            language,
            count: Object.keys(translations).length,
        });
        await Editor.Message.request('scene', 'execute-scene-script', {
            name: PACKAGE_NAME,
            method: 'refreshI18nComponents',
            args: [translations],
        });
        logI18nStep('refresh-scene:done', { bundleName, language });
    }
    catch (error) {
        console.warn(`[${PACKAGE_NAME}] Failed to refresh i18n labels in scene:`, error);
    }
}
function scheduleRefreshI18nComponentsInScene(delay = 500) {
    setTimeout(() => {
        void refreshI18nComponentsInScene();
    }, delay);
}
function isSameResolution(a, b) {
    if (!a || typeof a !== 'object')
        return false;
    const record = a;
    return !!record.fitWidth === b.fitWidth
        && !!record.fitHeight === b.fitHeight
        && Number(record.width) === b.width
        && Number(record.height) === b.height;
}
async function queryDesignResolution(reason) {
    try {
        const value = await Editor.Message.request('project', 'query-config', 'project', 'general.designResolution');
        logStep('queryDesignResolution:result', { reason, value });
        return value;
    }
    catch (error) {
        logStep('queryDesignResolution:error', { reason, error });
        return undefined;
    }
}
async function saveCurrentScene(reason) {
    logStep('saveCurrentScene:start', { reason, message: SCENE_SAVE_MESSAGE });
    try {
        logStep('saveCurrentScene:request', { reason, message: SCENE_SAVE_MESSAGE });
        const result = await Editor.Message.request('scene', SCENE_SAVE_MESSAGE);
        logStep('saveCurrentScene:result', { reason, message: SCENE_SAVE_MESSAGE, result });
        return true;
    }
    catch (error) {
        logStep('saveCurrentScene:error', { reason, message: SCENE_SAVE_MESSAGE, error });
    }
    console.warn(`[${PACKAGE_NAME}] Failed to save current scene before applying design resolution.`);
    return false;
}
function readDumpValue(dump) {
    if (dump && typeof dump === 'object' && 'value' in dump) {
        return dump.value;
    }
    return dump;
}
function isNexusSettingsComponent(comp) {
    const value = comp.value;
    if (!value || typeof value !== 'object')
        return false;
    const name = readDumpValue(value.name);
    return name === COMPONENT_NAME
        || name === LEGACY_COMPONENT_NAME
        || comp.name === COMPONENT_NAME
        || comp.name === LEGACY_COMPONENT_NAME
        || 'orientation' in value
        || '_orientation' in value;
}
function findNexusSettings(root) {
    var _a, _b;
    if (!root)
        return undefined;
    const comps = (_a = root.__comps__) !== null && _a !== void 0 ? _a : [];
    const matched = comps.find(isNexusSettingsComponent);
    if (matched)
        return matched;
    for (const child of (_b = root.children) !== null && _b !== void 0 ? _b : []) {
        const result = findNexusSettings(child);
        if (result)
            return result;
    }
    return undefined;
}
function settingsFromComponent(comp) {
    var _a, _b, _c, _d;
    const value = comp.value;
    if (!value || typeof value !== 'object')
        return undefined;
    const record = value;
    if (!('orientation' in record) && !('_orientation' in record))
        return undefined;
    const orientation = Number((_b = (_a = readDumpValue(record.orientation)) !== null && _a !== void 0 ? _a : readDumpValue(record._orientation)) !== null && _b !== void 0 ? _b : 0);
    const bundleName = String((_d = (_c = readDumpValue(record.bundleName)) !== null && _c !== void 0 ? _c : readDumpValue(record._bundleName)) !== null && _d !== void 0 ? _d : '');
    return {
        bundleName,
        editorLanguage: currentNexusSettings.editorLanguage || DEFAULT_EDITOR_LANGUAGE,
        orientation,
    };
}
function resolutionFromSettings(settings) {
    return settings.orientation === 1 ? PORTRAIT : LANDSCAPE;
}
function updateCurrentNexusSettings(settings) {
    var _a, _b, _c, _d;
    const previousBundleName = currentNexusSettings.bundleName;
    const previousEditorLanguage = currentNexusSettings.editorLanguage;
    currentNexusSettings = {
        bundleName: (_a = settings.bundleName) !== null && _a !== void 0 ? _a : currentNexusSettings.bundleName,
        editorLanguage: ((_b = settings.editorLanguage) !== null && _b !== void 0 ? _b : currentNexusSettings.editorLanguage) || DEFAULT_EDITOR_LANGUAGE,
        orientation: Number((_d = (_c = settings.orientation) !== null && _c !== void 0 ? _c : currentNexusSettings.orientation) !== null && _d !== void 0 ? _d : 0),
    };
    if (currentNexusSettings.bundleName !== previousBundleName
        || currentNexusSettings.editorLanguage !== previousEditorLanguage) {
        i18nRevision++;
    }
    logI18nStep('settings:update', currentNexusSettings);
    return currentNexusSettings;
}
async function loadEditorLanguage() {
    try {
        const value = await Editor.Profile.getProject(PACKAGE_NAME, EDITOR_LANGUAGE_PROFILE_KEY, 'project');
        if (typeof value === 'string' && value.trim()) {
            return value.trim();
        }
    }
    catch (error) {
        logI18nStep('load-editor-language:error', error);
    }
    return DEFAULT_EDITOR_LANGUAGE;
}
async function initializeEditorLanguage() {
    const editorLanguage = await loadEditorLanguage();
    const languages = await loadI18nLanguages();
    currentI18nLanguages = normalizeLanguages([...languages, editorLanguage]);
    const nextEditorLanguage = currentI18nLanguages.includes(editorLanguage) ? editorLanguage : currentI18nLanguages[0];
    updateCurrentNexusSettings({ editorLanguage: nextEditorLanguage });
}
async function saveEditorLanguage(editorLanguage) {
    const value = editorLanguage.trim() || DEFAULT_EDITOR_LANGUAGE;
    if (!currentI18nLanguages.includes(value)) {
        currentI18nLanguages = normalizeLanguages([...currentI18nLanguages, value]);
        await saveI18nLanguages(currentI18nLanguages);
    }
    await Editor.Profile.setProject(PACKAGE_NAME, EDITOR_LANGUAGE_PROFILE_KEY, value, 'project');
    updateCurrentNexusSettings({ editorLanguage: value });
    return value;
}
async function loadI18nLanguages() {
    try {
        const value = await Editor.Profile.getProject(PACKAGE_NAME, I18N_LANGUAGES_PROFILE_KEY, 'project');
        if (Array.isArray(value)) {
            return normalizeLanguages(value);
        }
    }
    catch (error) {
        logI18nStep('load-i18n-languages:error', error);
    }
    return normalizeLanguages(availableEditorLanguages());
}
async function saveI18nLanguages(languages) {
    const values = normalizeLanguages(languages);
    currentI18nLanguages = values;
    await Editor.Profile.setProject(PACKAGE_NAME, I18N_LANGUAGES_PROFILE_KEY, values, 'project');
    return values;
}
async function waitSceneReady(maxRetry = 20) {
    logStep('waitSceneReady:start', { maxRetry });
    for (let i = 0; i < maxRetry; i++) {
        try {
            const ready = await Editor.Message.request('scene', 'query-is-ready');
            logStep('waitSceneReady:query', { retry: i + 1, ready });
            if (ready) {
                logStep('waitSceneReady:ready', { retry: i + 1 });
                return true;
            }
        }
        catch (error) {
            logStep('waitSceneReady:error', { retry: i + 1, error });
        }
        await new Promise((resolve) => setTimeout(resolve, 100));
    }
    return false;
}
async function applyDesignResolution(resolution, reason, options = {}) {
    logStep('applyDesignResolution:request', { reason, resolution, options });
    const key = resolutionKey(resolution);
    if (!options.force && lastAppliedResolutionKey === key) {
        logStep('applyDesignResolution:duplicate-still-apply', { reason, resolution });
    }
    const before = await queryDesignResolution(`${reason}:before`);
    const changed = !isSameResolution(before, resolution);
    logStep('applyDesignResolution:change-check', { reason, before, resolution, changed });
    if (!options.force && !changed) {
        lastAppliedResolutionKey = key;
        logStep('applyDesignResolution:skip-unchanged', { reason, resolution });
        if (options.refreshSceneWhenUnchanged && options.reloadScene !== false) {
            await refreshDesignResolutionInScene(resolution, 'unchanged-resolution');
        }
        return;
    }
    const ok = await Editor.Message.request('project', 'set-config', 'project', 'general.designResolution', resolution);
    logStep('applyDesignResolution:result', { reason, resolution, ok });
    if (!ok) {
        console.warn(`[${PACKAGE_NAME}] Failed to apply design resolution.`);
        return;
    }
    lastAppliedResolutionKey = key;
    await queryDesignResolution(`${reason}:after`);
    if (options.reloadScene !== false && (changed || options.refreshSceneWhenUnchanged)) {
        await refreshDesignResolutionInScene(resolution, 'applied-resolution');
    }
    else if (!changed) {
        logStep('applyDesignResolution:skip-soft-reload-unchanged', { reason });
    }
    else {
        logStep('applyDesignResolution:skip-soft-reload', { reason });
    }
}
async function applyNexusSettings(settings, reason, options = {}) {
    const next = updateCurrentNexusSettings(settings);
    await applyDesignResolution(resolutionFromSettings(next), reason, options);
    await refreshI18nComponentsInScene();
    scheduleRefreshI18nComponentsInScene();
}
function readJsonFile(file) {
    logStep('readJsonFile:start', { file });
    try {
        const data = JSON.parse((0, fs_1.readFileSync)(file, 'utf8'));
        logStep('readJsonFile:success', { file });
        return data;
    }
    catch (error) {
        logStep('readJsonFile:error', { file, error });
        return undefined;
    }
}
function readI18nFile(bundleName, language) {
    logI18nStep('read-file:start', { bundleName, language });
    const languageNames = languagePathNames(language);
    const candidates = [];
    for (const lang of languageNames) {
        candidates.push(...languageBundleFiles(lang, 'common'));
        if (bundleName) {
            candidates.push(...languageBundleFiles(lang, bundleName));
        }
    }
    const result = {};
    for (const file of unique(candidates)) {
        if (!(0, fs_1.existsSync)(file)) {
            logI18nStep('read-file:missing', { file });
            continue;
        }
        const data = readJsonFile(file);
        if (!data) {
            logI18nStep('read-file:invalid-json', { file });
            continue;
        }
        let count = 0;
        for (const [key, value] of Object.entries(data)) {
            if (typeof value === 'string') {
                result[key] = value;
                count++;
            }
        }
        logI18nStep('read-file:loaded', { file, count });
    }
    logI18nStep('read-file:done', { bundleName, language, count: Object.keys(result).length });
    return result;
}
function languagePathNames(language) {
    const names = [language];
    if (language.includes('_'))
        names.push(language.replace(/_/g, '-'));
    if (language.includes('-'))
        names.push(language.replace(/-/g, '_'));
    return unique(names.filter(Boolean));
}
function languageBundleFiles(language, bundleName) {
    const root = (0, path_1.join)(Editor.Project.path, 'assets', 'languages', language, bundleName);
    return [
        `${root}.json`,
        (0, path_1.join)(root, `${language}.json`),
        (0, path_1.join)(root, `${language.replace(/-/g, '_')}.json`),
        (0, path_1.join)(root, 'index.json'),
    ];
}
function availableEditorLanguages() {
    const result = [DEFAULT_EDITOR_LANGUAGE];
    const languageRoot = (0, path_1.join)(Editor.Project.path, 'assets', 'languages');
    if ((0, fs_1.existsSync)(languageRoot)) {
        for (const entry of (0, fs_1.readdirSync)(languageRoot)) {
            const path = (0, path_1.join)(languageRoot, entry);
            if ((0, fs_1.statSync)(path).isDirectory()) {
                result.push(entry);
            }
        }
    }
    return unique(result).sort();
}
function normalizeLanguages(languages) {
    const result = languages
        .map((language) => typeof language === 'string' ? language.trim() : '')
        .filter(Boolean);
    return unique(result.length > 0 ? result : [DEFAULT_EDITOR_LANGUAGE]);
}
function unique(items) {
    return items.filter((item, index) => items.indexOf(item) === index);
}
function formatText(text, params) {
    if (!params)
        return text;
    let result = text;
    for (const key of Object.keys(params)) {
        result = result.replace(new RegExp(`\\{${key}\\}`, 'g'), String(params[key]));
    }
    return result;
}
function queryI18nText(key, params) {
    var _a;
    const language = currentNexusSettings.editorLanguage || DEFAULT_EDITOR_LANGUAGE;
    const bundleName = currentNexusSettings.bundleName || '';
    logI18nStep('query-text:start', { key, bundleName, language, hasParams: !!params });
    const translations = readI18nFile(bundleName, language);
    const result = formatText((_a = translations[key]) !== null && _a !== void 0 ? _a : key, params);
    logI18nStep('query-text:result', { key, result, matched: result !== key });
    return result;
}
async function parseI18nSpriteAsset(uuid) {
    return parseI18nLocalizedAsset(uuid, stripSpritePathDecorations);
}
async function parseI18nLocalizedAsset(uuid, stripPathDecorations = stripI18nAssetPathDecorations) {
    const info = await queryAssetInfo(uuid);
    const infoUrl = info === null || info === void 0 ? void 0 : info.url;
    const infoSource = info === null || info === void 0 ? void 0 : info.source;
    const url = normalizeAssetUrl(typeof infoUrl === 'string' ? infoUrl : typeof infoSource === 'string' ? infoSource : '');
    if (!url)
        return null;
    const parsed = parseI18nAssetUrl(url);
    if (!parsed)
        return null;
    return {
        bundleName: parsed.bundleName,
        relativePath: stripPathDecorations(parsed.relativePath),
    };
}
async function queryI18nSpriteAsset(bundleName, relativePath) {
    const cleanBundleName = String(bundleName || '').trim();
    const cleanRelativePath = stripSpritePathDecorations(String(relativePath || '').trim());
    if (!cleanBundleName || !cleanRelativePath)
        return null;
    const languages = languagePathNames(currentNexusSettings.editorLanguage || DEFAULT_EDITOR_LANGUAGE);
    for (const language of languages) {
        const result = await queryI18nSpriteAssetByLanguage(language, cleanBundleName, cleanRelativePath);
        if (result)
            return result;
    }
    return null;
}
async function queryI18nSpineAsset(bundleName, relativePath) {
    return queryI18nAsset(bundleName, relativePath, I18N_SPINE_EXTENSIONS, findAssetUuid);
}
async function queryI18nDragonBonesAsset(bundleName, relativePath) {
    return queryI18nAsset(bundleName, relativePath, I18N_DRAGON_BONES_ASSET_EXTENSIONS, findAssetUuid);
}
async function queryI18nDragonBonesAtlasAsset(bundleName, relativePath) {
    return queryI18nAsset(bundleName, relativePath, I18N_DRAGON_BONES_ATLAS_EXTENSIONS, findAssetUuid);
}
async function queryI18nAsset(bundleName, relativePath, extensions, findUuid) {
    const cleanBundleName = String(bundleName || '').trim();
    const cleanRelativePath = stripI18nAssetPathDecorations(String(relativePath || '').trim());
    if (!cleanBundleName || !cleanRelativePath)
        return null;
    const languages = languagePathNames(currentNexusSettings.editorLanguage || DEFAULT_EDITOR_LANGUAGE);
    for (const language of languages) {
        for (const ext of extensions) {
            const assetUrl = `db://assets/languages/${language}/${cleanBundleName}/${cleanRelativePath}${ext}`;
            const info = await queryAssetInfo(assetUrl);
            const uuid = findUuid(info);
            if (uuid) {
                return { uuid, url: assetUrl };
            }
        }
    }
    return null;
}
async function queryI18nSpriteAssetByLanguage(language, bundleName, relativePath) {
    for (const ext of I18N_SPRITE_EXTENSIONS) {
        const assetUrl = `db://assets/languages/${language}/${bundleName}/${relativePath}${ext}`;
        const info = await queryAssetInfo(assetUrl);
        const uuid = findSpriteFrameUuid(info);
        if (uuid) {
            return { uuid, url: assetUrl };
        }
    }
    return null;
}
async function queryAssetInfo(urlOrUuidOrPath) {
    try {
        return await Editor.Message.request('asset-db', 'query-asset-info', urlOrUuidOrPath);
    }
    catch (error) {
        logStep('queryAssetInfo:error', { urlOrUuidOrPath, error });
        return null;
    }
}
function findSpriteFrameUuid(info) {
    if (!info)
        return '';
    if (info.type === 'cc.SpriteFrame' || info.importer === 'sprite-frame' || info.name === 'spriteFrame') {
        return typeof info.uuid === 'string' ? info.uuid : '';
    }
    const subAssets = info.subAssets;
    if (!subAssets || typeof subAssets !== 'object')
        return '';
    for (const subAsset of Object.values(subAssets)) {
        if (!subAsset || typeof subAsset !== 'object')
            continue;
        const record = subAsset;
        if (record.importer === 'sprite-frame' || record.name === 'spriteFrame' || record.type === 'cc.SpriteFrame') {
            return typeof record.uuid === 'string' ? record.uuid : '';
        }
    }
    return '';
}
function findAssetUuid(info) {
    return typeof (info === null || info === void 0 ? void 0 : info.uuid) === 'string' ? info.uuid : '';
}
function normalizeAssetUrl(url) {
    return url.replace(/\/spriteFrame$/, '');
}
function parseI18nAssetUrl(url) {
    const match = normalizeAssetUrl(url).match(/^db:\/\/assets\/languages\/([^/]+)\/([^/]+)\/(.+)$/);
    if (!match)
        return null;
    return {
        language: match[1],
        bundleName: match[2],
        relativePath: stripSpritePathDecorations(match[3]),
    };
}
function stripSpritePathDecorations(path) {
    return path
        .replace(/\/spriteFrame$/, '')
        .replace(/\.(png|jpg|jpeg|webp)$/i, '');
}
function stripI18nAssetPathDecorations(path) {
    return path
        .replace(/\/spriteFrame$/, '')
        .replace(/\.(png|jpg|jpeg|webp|skel|json|atlas)$/i, '');
}
function walkFiles(root, matcher) {
    if (!(0, fs_1.existsSync)(root)) {
        logStep('walkFiles:missing-root', { root });
        return [];
    }
    const result = [];
    for (const entry of (0, fs_1.readdirSync)(root)) {
        const file = (0, path_1.join)(root, entry);
        const stat = (0, fs_1.statSync)(file);
        if (stat.isDirectory()) {
            result.push(...walkFiles(file, matcher));
        }
        else if (matcher(file)) {
            result.push(file);
        }
    }
    return result;
}
function readCurrentSceneUuid() {
    if (currentSceneUuid) {
        logStep('readCurrentSceneUuid:from-broadcast', { uuid: currentSceneUuid });
        return currentSceneUuid;
    }
    const settingsPath = (0, path_1.join)(Editor.Project.path, SCENE_SETTINGS_PATH);
    logStep('readCurrentSceneUuid:from-settings:start', { settingsPath });
    const settings = readJsonFile(settingsPath);
    const uuid = settings === null || settings === void 0 ? void 0 : settings['current-scene'];
    const result = typeof uuid === 'string' && uuid.length > 0 ? uuid : undefined;
    logStep('readCurrentSceneUuid:from-settings:result', { uuid: result });
    return result;
}
function findScenePathByUuid(uuid) {
    const assetsRoot = (0, path_1.join)(Editor.Project.path, 'assets');
    logStep('findScenePathByUuid:start', { uuid, assetsRoot });
    const sceneMetas = walkFiles(assetsRoot, (file) => file.endsWith('.scene.meta'));
    logStep('findScenePathByUuid:metas-found', { count: sceneMetas.length });
    for (const metaPath of sceneMetas) {
        const meta = readJsonFile(metaPath);
        if ((meta === null || meta === void 0 ? void 0 : meta.uuid) === uuid) {
            const scenePath = metaPath.replace(/\.meta$/, '');
            logStep('findScenePathByUuid:matched-meta', { metaPath, scenePath, exists: (0, fs_1.existsSync)(scenePath) });
            return (0, fs_1.existsSync)(scenePath) ? scenePath : undefined;
        }
    }
    logStep('findScenePathByUuid:not-found', { uuid });
    return undefined;
}
function findScenePathByRootName(rootName) {
    const assetsRoot = (0, path_1.join)(Editor.Project.path, 'assets');
    logStep('findScenePathByRootName:start', { rootName, assetsRoot });
    const sceneMetas = walkFiles(assetsRoot, (file) => file.endsWith('.scene.meta'));
    logStep('findScenePathByRootName:metas-found', { count: sceneMetas.length });
    for (const metaPath of sceneMetas) {
        const scenePath = metaPath.replace(/\.meta$/, '');
        const sceneName = (0, path_1.basename)(scenePath, '.scene');
        if (sceneName === rootName) {
            logStep('findScenePathByRootName:matched-file-name', { sceneName, metaPath, scenePath, exists: (0, fs_1.existsSync)(scenePath) });
            return (0, fs_1.existsSync)(scenePath) ? scenePath : undefined;
        }
    }
    logStep('findScenePathByRootName:not-found', { rootName });
    return undefined;
}
function findSettingsInSerializedScene(sceneData, path = '$') {
    if (Array.isArray(sceneData)) {
        for (let i = 0; i < sceneData.length; i++) {
            const result = findSettingsInSerializedScene(sceneData[i], `${path}[${i}]`);
            if (result !== undefined)
                return result;
        }
        return undefined;
    }
    if (!sceneData || typeof sceneData !== 'object')
        return undefined;
    const record = sceneData;
    if (typeof record.orientation === 'number'
        || typeof record._orientation === 'number') {
        const orientation = typeof record.orientation === 'number' ? record.orientation : record._orientation;
        const bundleName = typeof record.bundleName === 'string' ? record.bundleName : record._bundleName;
        const settings = {
            bundleName: typeof bundleName === 'string' ? bundleName : '',
            editorLanguage: currentNexusSettings.editorLanguage || DEFAULT_EDITOR_LANGUAGE,
            orientation: typeof orientation === 'number' ? orientation : 0,
        };
        logStep('findSettingsInSerializedScene:hit', { path, settings, type: record.__type__ });
        return settings;
    }
    for (const [key, value] of Object.entries(record)) {
        const result = findSettingsInSerializedScene(value, `${path}.${key}`);
        if (result !== undefined)
            return result;
    }
    return undefined;
}
function settingsFromCurrentSceneAsset() {
    logStep('settingsFromCurrentSceneAsset:start');
    const uuid = readCurrentSceneUuid();
    if (!uuid) {
        logStep('settingsFromCurrentSceneAsset:no-current-uuid');
        return undefined;
    }
    const scenePath = findScenePathByUuid(uuid);
    if (!scenePath) {
        console.warn(`[${PACKAGE_NAME}] Could not find scene file for uuid: ${uuid}`);
        return undefined;
    }
    const sceneData = readJsonFile(scenePath);
    if (!sceneData) {
        logStep('settingsFromCurrentSceneAsset:no-scene-data', { scenePath });
        return undefined;
    }
    const settings = findSettingsInSerializedScene(sceneData);
    if (!settings) {
        logStep('settingsFromCurrentSceneAsset:no-component', { scenePath });
        return undefined;
    }
    logStep('settingsFromCurrentSceneAsset:resolved', { uuid, scenePath, settings });
    return settings;
}
function settingsFromScenePath(scenePath, reason) {
    const sceneData = readJsonFile(scenePath);
    if (!sceneData) {
        logStep('settingsFromScenePath:no-scene-data', { scenePath, reason });
        return undefined;
    }
    const settings = findSettingsInSerializedScene(sceneData);
    if (!settings) {
        logStep('settingsFromScenePath:no-component', { scenePath, reason });
        return undefined;
    }
    logStep('settingsFromScenePath:resolved', { reason, scenePath, settings });
    return settings;
}
async function syncFromCurrentScene(options = {}) {
    var _a, _b, _c, _d;
    logStep('syncFromCurrentScene:start', { currentSceneUuid });
    const ready = await waitSceneReady();
    if (!ready) {
        console.warn(`[${PACKAGE_NAME}] Scene is not ready, skip resolution sync.`);
        return;
    }
    const tree = await Editor.Message.request('scene', 'query-node-tree');
    const rootName = readDumpValue(tree === null || tree === void 0 ? void 0 : tree.name);
    logStep('syncFromCurrentScene:query-node-tree-result', {
        hasTree: !!tree,
        rootName,
        childCount: (_b = (_a = tree === null || tree === void 0 ? void 0 : tree.children) === null || _a === void 0 ? void 0 : _a.length) !== null && _b !== void 0 ? _b : 0,
        compCount: (_d = (_c = tree === null || tree === void 0 ? void 0 : tree.__comps__) === null || _c === void 0 ? void 0 : _c.length) !== null && _d !== void 0 ? _d : 0,
    });
    const comp = findNexusSettings(tree);
    if (comp) {
        const settings = settingsFromComponent(comp);
        if (settings) {
            await applyNexusSettings(settings, `Synced from live ${COMPONENT_NAME}`, options);
            return;
        }
        console.warn(`[${PACKAGE_NAME}] Invalid live ${COMPONENT_NAME} component data.`);
    }
    else {
        logStep('syncFromCurrentScene:no-live-component');
    }
    if (rootName) {
        const scenePath = findScenePathByRootName(rootName);
        if (scenePath) {
            const settingsFromRootName = settingsFromScenePath(scenePath, `rootName=${rootName}`);
            if (settingsFromRootName) {
                await applyNexusSettings(settingsFromRootName, `Synced from ${COMPONENT_NAME} scene asset by root name`, options);
                return;
            }
        }
    }
    const settingsFromAsset = settingsFromCurrentSceneAsset();
    if (settingsFromAsset) {
        await applyNexusSettings(settingsFromAsset, `Synced from ${COMPONENT_NAME} scene asset`, options);
        return;
    }
    logStep('syncFromCurrentScene:no-component');
}
function scheduleSyncFromCurrentScene(options = {}) {
    logStep('scheduleSyncFromCurrentScene', { hadPendingTimer: !!syncTimer, currentSceneUuid });
    if (syncTimer)
        clearTimeout(syncTimer);
    syncTimer = setTimeout(() => {
        syncTimer = undefined;
        void syncFromCurrentScene(options).catch((error) => {
            console.error(`[${PACKAGE_NAME}] Sync failed:`, error);
        });
    }, 300);
}
function addBroadcastListener(message, handler) {
    var _a;
    const protectedMessage = Editor.Message.__protected__;
    (_a = protectedMessage === null || protectedMessage === void 0 ? void 0 : protectedMessage.addBroadcastListener) === null || _a === void 0 ? void 0 : _a.call(protectedMessage, message, handler);
}
function removeBroadcastListener(message, handler) {
    var _a;
    const protectedMessage = Editor.Message.__protected__;
    (_a = protectedMessage === null || protectedMessage === void 0 ? void 0 : protectedMessage.removeBroadcastListener) === null || _a === void 0 ? void 0 : _a.call(protectedMessage, message, handler);
}
function updateCurrentSceneUuid(args) {
    logStep('updateCurrentSceneUuid:args', args);
    const uuid = args.find((arg) => typeof arg === 'string' && /^[0-9a-f-]{32,36}$/i.test(arg));
    if (typeof uuid === 'string') {
        currentSceneUuid = uuid;
        logStep('updateCurrentSceneUuid:matched', { uuid });
    }
    else {
        logStep('updateCurrentSceneUuid:not-matched');
    }
}
const onSceneOpened = (...args) => {
    logStep('event:multi-open-scene', args);
    updateCurrentSceneUuid(args);
    scheduleSyncFromCurrentScene({ refreshSceneWhenUnchanged: true });
};
const onSceneFocused = (...args) => {
    logStep('event:multi-scene-focus', args);
    updateCurrentSceneUuid(args);
    scheduleSyncFromCurrentScene({ refreshSceneWhenUnchanged: true });
};
const onSceneDirty = (...args) => {
    logStep('event:multi-scene-dirty', args);
    updateCurrentSceneUuid(args);
    scheduleSyncFromCurrentScene();
};
exports.methods = {
    showLog() {
        console.log('Nexus Framework');
    },
    async openI18nPanel() {
        await Editor.Panel.open(`${PACKAGE_NAME}.i18n`);
    },
    queryI18nPanelState() {
        return {
            bundleName: currentNexusSettings.bundleName,
            editorLanguage: currentNexusSettings.editorLanguage || DEFAULT_EDITOR_LANGUAGE,
            languages: currentI18nLanguages,
        };
    },
    async setEditorLanguage(editorLanguage) {
        const value = await saveEditorLanguage(String(editorLanguage || ''));
        await refreshI18nComponentsInScene();
        return {
            bundleName: currentNexusSettings.bundleName,
            editorLanguage: value,
            languages: currentI18nLanguages,
        };
    },
    async setI18nLanguages(languages, editorLanguage) {
        const values = await saveI18nLanguages(Array.isArray(languages) ? normalizeLanguages(languages) : []);
        const preferredLanguage = typeof editorLanguage === 'string' && values.includes(editorLanguage)
            ? editorLanguage
            : values.includes(currentNexusSettings.editorLanguage)
                ? currentNexusSettings.editorLanguage
                : values[0];
        const value = await saveEditorLanguage(preferredLanguage);
        await refreshI18nComponentsInScene();
        return {
            bundleName: currentNexusSettings.bundleName,
            editorLanguage: value,
            languages: currentI18nLanguages,
        };
    },
    syncCurrentScene() {
        logStep('method:syncCurrentScene');
        scheduleSyncFromCurrentScene();
    },
    async syncOrientation(orientation) {
        const value = Number(orientation);
        logStep('method:syncOrientation', { orientation, value });
        const saved = await saveCurrentScene(`live ${COMPONENT_NAME} inspector`);
        if (!saved)
            return;
        await applyNexusSettings(Object.assign(Object.assign({}, currentNexusSettings), { orientation: value }), `Synced from live ${COMPONENT_NAME} inspector`, {
            force: true,
            reloadScene: true,
            refreshSceneWhenUnchanged: true,
        });
    },
    async syncNexusSettings(settings) {
        logI18nStep('method:syncNexusSettings', { settings });
        const saved = await saveCurrentScene(`live ${COMPONENT_NAME} inspector`);
        if (!saved)
            return;
        await applyNexusSettings(updateCurrentNexusSettings(settings), `Synced from live ${COMPONENT_NAME} inspector`, {
            force: true,
            reloadScene: true,
            refreshSceneWhenUnchanged: true,
        });
    },
    queryI18nText(key, params) {
        if (!key)
            return '';
        logI18nStep('method:queryI18nText', { key, hasParams: !!params });
        return queryI18nText(key, params);
    },
    queryI18nEditorState() {
        return {
            revision: i18nRevision,
            bundleName: currentNexusSettings.bundleName,
            editorLanguage: currentNexusSettings.editorLanguage || DEFAULT_EDITOR_LANGUAGE,
        };
    },
    parseI18nSpriteAsset(uuid) {
        return parseI18nSpriteAsset(String(uuid || ''));
    },
    queryI18nSpriteAsset(bundleName, relativePath) {
        return queryI18nSpriteAsset(String(bundleName || ''), String(relativePath || ''));
    },
    parseI18nAsset(uuid) {
        return parseI18nLocalizedAsset(String(uuid || ''));
    },
    'parse-i18n-asset'(uuid) {
        return parseI18nLocalizedAsset(String(uuid || ''));
    },
    queryI18nSpineAsset(bundleName, relativePath) {
        return queryI18nSpineAsset(String(bundleName || ''), String(relativePath || ''));
    },
    'query-i18n-spine-asset'(bundleName, relativePath) {
        return queryI18nSpineAsset(String(bundleName || ''), String(relativePath || ''));
    },
    queryI18nDragonBonesAsset(bundleName, relativePath) {
        return queryI18nDragonBonesAsset(String(bundleName || ''), String(relativePath || ''));
    },
    'query-i18n-dragon-bones-asset'(bundleName, relativePath) {
        return queryI18nDragonBonesAsset(String(bundleName || ''), String(relativePath || ''));
    },
    queryI18nDragonBonesAtlasAsset(bundleName, relativePath) {
        return queryI18nDragonBonesAtlasAsset(String(bundleName || ''), String(relativePath || ''));
    },
    'query-i18n-dragon-bones-atlas-asset'(bundleName, relativePath) {
        return queryI18nDragonBonesAtlasAsset(String(bundleName || ''), String(relativePath || ''));
    },
    onSceneReady() {
        logStep('method:onSceneReady');
        scheduleSyncFromCurrentScene({ refreshSceneWhenUnchanged: true });
    },
    async switchLandscape() {
        await applyDesignResolution(LANDSCAPE, 'Manual landscape switch');
    },
    async switchPortrait() {
        await applyDesignResolution(PORTRAIT, 'Manual portrait switch');
    },
};
/**
 * @en Method Triggered on Extension Startup
 * @zh 扩展启动时触发的方法
 */
function load() {
    console.log(`[${PACKAGE_NAME}] load ${BUILD_TAG}`);
    addBroadcastListener('multi-open-scene', onSceneOpened);
    addBroadcastListener('multi-scene-focus', onSceneFocused);
    addBroadcastListener('multi-scene-dirty', onSceneDirty);
    void initializeEditorLanguage().finally(() => {
        scheduleSyncFromCurrentScene({ refreshSceneWhenUnchanged: true });
    });
}
/**
 * @en Method triggered when uninstalling the extension
 * @zh 卸载扩展时触发的方法
 */
function unload() {
    logStep('unload:start');
    if (syncTimer) {
        clearTimeout(syncTimer);
        syncTimer = undefined;
    }
    removeBroadcastListener('multi-open-scene', onSceneOpened);
    removeBroadcastListener('multi-scene-focus', onSceneFocused);
    removeBroadcastListener('multi-scene-dirty', onSceneDirty);
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoibWFpbi5qcyIsInNvdXJjZVJvb3QiOiIiLCJzb3VyY2VzIjpbIi4uL3NvdXJjZS9tYWluLnRzIl0sIm5hbWVzIjpbXSwibWFwcGluZ3MiOiI7OztBQXlpQ0Esb0JBUUM7QUFNRCx3QkFXQztBQWxrQ0QsMkJBQXFFO0FBQ3JFLCtCQUFzQztBQW1DdEMsTUFBTSxZQUFZLEdBQUcsaUJBQWlCLENBQUM7QUFDdkMsTUFBTSxjQUFjLEdBQUcsZUFBZSxDQUFDO0FBQ3ZDLE1BQU0scUJBQXFCLEdBQUcsaUJBQWlCLENBQUM7QUFDaEQsTUFBTSxtQkFBbUIsR0FBRyxpQ0FBaUMsQ0FBQztBQUM5RCxNQUFNLFNBQVMsR0FBRyx1Q0FBdUMsQ0FBQztBQUMxRCxNQUFNLEtBQUssR0FBRyxLQUFLLENBQUM7QUFDcEIsTUFBTSxVQUFVLEdBQUcsS0FBSyxDQUFDO0FBQ3pCLE1BQU0sa0JBQWtCLEdBQUcsWUFBWSxDQUFDO0FBQ3hDLE1BQU0sdUJBQXVCLEdBQUcsT0FBTyxDQUFDO0FBQ3hDLE1BQU0sMkJBQTJCLEdBQUcscUJBQXFCLENBQUM7QUFDMUQsTUFBTSwwQkFBMEIsR0FBRyxnQkFBZ0IsQ0FBQztBQUNwRCxNQUFNLHNCQUFzQixHQUFHLENBQUMsTUFBTSxFQUFFLE1BQU0sRUFBRSxPQUFPLEVBQUUsT0FBTyxDQUFDLENBQUM7QUFDbEUsTUFBTSxxQkFBcUIsR0FBRyxDQUFDLE9BQU8sRUFBRSxPQUFPLENBQUMsQ0FBQztBQUNqRCxNQUFNLGtDQUFrQyxHQUFHLENBQUMsT0FBTyxDQUFDLENBQUM7QUFDckQsTUFBTSxrQ0FBa0MsR0FBRyxDQUFDLE9BQU8sRUFBRSxRQUFRLENBQUMsQ0FBQztBQUUvRCxNQUFNLFNBQVMsR0FBcUI7SUFDaEMsUUFBUSxFQUFFLEtBQUs7SUFDZixTQUFTLEVBQUUsSUFBSTtJQUNmLEtBQUssRUFBRSxJQUFJO0lBQ1gsTUFBTSxFQUFFLEdBQUc7Q0FDZCxDQUFDO0FBRUYsTUFBTSxRQUFRLEdBQXFCO0lBQy9CLFFBQVEsRUFBRSxJQUFJO0lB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YSxDQUFDLENBQUM7SUFDM0QsdUJBQXVCLENBQUMsbUJBQW1CLEVBQUUsY0FBYyxDQUFDLENBQUM7SUFDN0QsdUJBQXVCLENBQUMsbUJBQW1CLEVBQUUsWUFBWSxDQUFDLENBQUM7QUFDL0QsQ0FBQyIsInNvdXJjZXNDb250ZW50IjpbImltcG9ydCB7IGV4aXN0c1N5bmMsIHJlYWRkaXJTeW5jLCByZWFkRmlsZVN5bmMsIHN0YXRTeW5jIH0gZnJvbSAnZnMnO1xyXG5pbXBvcnQgeyBiYXNlbmFtZSwgam9pbiB9IGZyb20gJ3BhdGgnO1xyXG5cclxudHlwZSBEZXNpZ25SZXNvbHV0aW9uID0ge1xyXG4gICAgZml0V2lkdGg6IGJvb2xlYW47XHJcbiAgICBmaXRIZWlnaHQ6IGJvb2xlYW47XHJcbiAgICB3aWR0aDogbnVtYmVyO1xyXG4gICAgaGVpZ2h0OiBudW1iZXI7XHJcbn07XHJcblxyXG50eXBlIE5leHVzU2V0dGluZ3NEYXRhID0ge1xyXG4gICAgYnVuZGxlTmFtZTogc3RyaW5nO1xyXG4gICAgZWRpdG9yTGFuZ3VhZ2U6IHN0cmluZztcclxuICAgIG9yaWVudGF0aW9uOiBudW1iZXI7XHJcbn07XHJcblxyXG50eXBlIEFwcGx5RGVzaWduUmVzb2x1dGlvbk9wdGlvbnMgPSB7XHJcbiAgICBmb3JjZT86IGJvb2xlYW47XHJcbiAgICByZWxvYWRTY2VuZT86IGJvb2xlYW47XHJcbiAgICByZWZyZXNoU2NlbmVXaGVuVW5jaGFuZ2VkPzogYm9vbGVhbjtcclxufTtcclxuXHJcbnR5cGUgRHVtcFByb3BlcnR5ID0ge1xyXG4gICAgdmFsdWU/OiB1bmtub3duO1xyXG4gICAgbmFtZT86IHN0cmluZztcclxuICAgIGRpc3BsYXlOYW1lPzogc3RyaW5nO1xyXG4gICAgdHlwZT86IHN0cmluZztcclxuICAgIFtrZXk6IHN0cmluZ106IHVua25vd247XHJcbn07XHJcblxyXG50eXBlIER1bXBOb2RlID0ge1xyXG4gICAgbmFtZT86IER1bXBQcm9wZXJ0eTtcclxuICAgIGNoaWxkcmVuPzogRHVtcE5vZGVbXTtcclxuICAgIF9fY29tcHNfXz86IER1bXBQcm9wZXJ0eVtdO1xyXG59O1xyXG5cclxuY29uc3QgUEFDS0FHRV9OQU1FID0gJ25leHVzLWZyYW1ld29yayc7XHJcbmNvbnN0IENPTVBPTkVOVF9OQU1FID0gJ05leHVzU2V0dGluZ3MnO1xyXG5jb25zdCBMRUdBQ1lfQ09NUE9ORU5UX05BTUUgPSAnU2NlbmVSZXNvbHV0aW9uJztcclxuY29uc3QgU0NFTkVfU0VUVElOR1NfUEFUSCA9ICdzZXR0aW5ncy92Mi9wYWNrYWdlcy9zY2VuZS5qc29uJztcclxuY29uc3QgQlVJTERfVEFHID0gJzIwMjYtMDUtMDYtZWRpdC1tb2RlLW9yaWVudGF0aW9uLXN5bmMnO1xyXG5jb25zdCBERUJVRyA9IGZhbHNlO1xyXG5jb25zdCBJMThOX0RFQlVHID0gZmFsc2U7XHJcbmNvbnN0IFNDRU5FX1NBVkVfTUVTU0FHRSA9ICdzYXZlLXNjZW5lJztcclxuY29uc3QgREVGQVVMVF9FRElUT1JfTEFOR1VBR0UgPSAnemhfQ04nO1xyXG5jb25zdCBFRElUT1JfTEFOR1VBR0VfUFJPRklMRV9LRVkgPSAnaTE4bi5lZGl0b3JMYW5ndWFnZSc7XHJcbmNvbnN0IEkxOE5fTEFOR1VBR0VTX1BST0ZJTEVfS0VZID0gJ2kxOG4ubGFuZ3VhZ2VzJztcclxuY29uc3QgSTE4Tl9TUFJJVEVfRVhURU5TSU9OUyA9IFsnLnBuZycsICcuanBnJywgJy5qcGVnJywgJy53ZWJwJ107XHJcbmNvbnN0IEkxOE5fU1BJTkVfRVhURU5TSU9OUyA9IFsnLnNrZWwnLCAnLmpzb24nXTtcclxuY29uc3QgSTE4Tl9EUkFHT05fQk9ORVNfQVNTRVRfRVhURU5TSU9OUyA9IFsnLmpzb24nXTtcclxuY29uc3QgSTE4Tl9EUkFHT05fQk9ORVNfQVRMQVNfRVhURU5TSU9OUyA9IFsnLmpzb24nLCAnLmF0bGFzJ107XHJcblxyXG5jb25zdCBMQU5EU0NBUEU6IERlc2lnblJlc29sdXRpb24gPSB7XHJcbiAgICBmaXRXaWR0aDogZmFsc2UsXHJcbiAgICBmaXRIZWlnaHQ6IHRydWUsXHJcbiAgICB3aWR0aDogMTMzNCxcclxuICAgIGhlaWdodDogNzUwLFxyXG59O1xyXG5cclxuY29uc3QgUE9SVFJBSVQ6IERlc2lnblJlc29sdXRpb24gPSB7XHJcbiAgICBmaXRXaWR0aDogdHJ1ZSxcclxuICAgIGZpdEhlaWdodDogZmFsc2UsXHJcbiAgICB3aWR0aDogNzUwLFxyXG4gICAgaGVpZ2h0OiAxMzM0LFxyXG59O1xyXG5cclxubGV0IHN5bmNUaW1lcjogTm9kZUpTLlRpbWVvdXQgfCB1bmRlZmluZWQ7XHJcbmxldCBjdXJyZW50U2NlbmVVdWlkOiBzdHJpbmcgfCB1bmRlZmluZWQ7XHJcbmxldCBsYXN0QXBwbGllZFJlc29sdXRpb25LZXk6IHN0cmluZyB8IHVuZGVmaW5lZDtcclxubGV0IGN1cnJlbnROZXh1c1NldHRpbmdzOiBOZXh1c1NldHRpbmdzRGF0YSA9IHtcclxuICAgIGJ1bmRsZU5hbWU6ICcnLFxyXG4gICAgZWRpdG9yTGFuZ3VhZ2U6IERFRkFVTFRfRURJVE9SX0xBTkdVQUdFLFxyXG4gICAgb3JpZW50YXRpb246IDAsXHJcbn07XHJcbmxldCBjdXJyZW50STE4bkxhbmd1YWdlczogc3RyaW5nW10gPSBbREVGQVVMVF9FRElUT1JfTEFOR1VBR0VdO1xyXG5sZXQgaTE4blJldmlzaW9uID0gMDtcclxuXHJcbmZ1bmN0aW9uIGxvZ1N0ZXAoc3RlcDogc3RyaW5nLCAuLi5hcmdzOiB1bmtub3duW10pOiB2b2lkIHtcclxuICAgIGlmICghREVCVUcpIHJldHVybjtcclxuICAgIGNvbnNvbGUubG9nKGBbJHtQQUNLQUdFX05BTUV9XVtkZWJ1Z10gJHtzdGVwfWAsIC4uLmFyZ3MpO1xyXG59XHJcblxyXG5mdW5jdGlvbiBsb2dJMThuU3RlcChzdGVwOiBzdHJpbmcsIC4uLmFyZ3M6IHVua25vd25bXSk6IHZvaWQge1xyXG4gICAgaWYgKCFJMThOX0RFQlVHKSByZXR1cm47XHJcbiAgICBjb25zb2xlLmxvZyhgWyR7UEFDS0FHRV9OQU1FfV1baTE4bl0gJHtzdGVwfWAsIC4uLmFyZ3MpO1xyXG59XHJcblxyXG5mdW5jdGlvbiByZXNvbHV0aW9uS2V5KHJlc29sdXRpb246IERlc2lnblJlc29sdXRpb24pOiBzdHJpbmcge1xyXG4gICAgcmV0dXJuIGAke3Jlc29sdXRpb24ud2lkdGh9eCR7cmVzb2x1dGlvbi5oZWlnaHR9OiR7cmVzb2x1dGlvbi5maXRXaWR0aCA/IDEgOiAwfToke3Jlc29sdXRpb24uZml0SGVpZ2h0ID8gMSA6IDB9YDtcclxufVxyXG5cclxuYXN5bmMgZnVuY3Rpb24gc29mdFJlbG9hZFNjZW5lKHJlYXNvbjogc3RyaW5nKTogUHJvbWlzZTx2b2lkPiB7XHJcbiAgICB0cnkge1xyXG4gICAgICAgIGF3YWl0IEVkaXRvci5NZXNzYWdlLnJlcXVlc3QoJ3NjZW5lJywgJ3NvZnQtcmVsb2FkJyk7XHJcbiAgICB9IGNhdGNoIChlcnJvcikge1xyXG4gICAgICAgIGNvbnNvbGUud2FybihgWyR7UEFDS0FHRV9OQU1FfV0gRmFpbGVkIHRvIHJlZnJlc2ggc2NlbmU6YCwgZXJyb3IpO1xyXG4gICAgfVxyXG59XHJcblxyXG5hc3luYyBmdW5jdGlvbiByZWZyZXNoRGVzaWduUmVzb2x1dGlvbkluU2NlbmUocmVzb2x1dGlvbjogRGVzaWduUmVzb2x1dGlvbiwgcmVhc29uOiBzdHJpbmcpOiBQcm9taXNlPHZvaWQ+IHtcclxuICAgIHRyeSB7XHJcbiAgICAgICAgYXdhaXQgRWRpdG9yLk1lc3NhZ2UucmVxdWVzdCgnc2NlbmUnLCAnZXhlY3V0ZS1zY2VuZS1zY3JpcHQnLCB7XHJcbiAgICAgICAgICAgIG5hbWU6IFBBQ0tBR0VfTkFNRSxcclxuICAgICAgICAgICAgbWV0aG9kOiAncmVmcmVzaERlc2lnblJlc29sdXRpb24nLFxyXG4gICAgICAgICAgICBhcmdzOiBbcmVzb2x1dGlvbl0sXHJcbiAgICAgICAgfSk7XHJcbiAgICB9IGNhdGNoIChlcnJvcikge1xyXG4gICAgICAgIGNvbnNvbGUud2FybihgWyR7UEFDS0FHRV9OQU1FfV0gRmFpbGVkIHRvIHJlZnJlc2ggZGVzaWduIHJlc29sdXRpb24sIGZhbGxiYWNrIHRvIHNjZW5lIHJlbG9hZDpgLCBlcnJvcik7XHJcbiAgICAgICAgYXdhaXQgc29mdFJlbG9hZFNjZW5lKHJlYXNvbik7XHJcbiAgICB9XHJcbn1cclxuXHJcbmFzeW5jIGZ1bmN0aW9uIHJlZnJlc2hJMThuQ29tcG9uZW50c0luU2NlbmUoKTogUHJvbWlzZTx2b2lkPiB7XHJcbiAgICB0cnkge1xyXG4gICAgICAgIGNvbnN0IGxhbmd1YWdlID0gY3VycmVudE5leHVzU2V0dGluZ3MuZWRpdG9yTGFuZ3VhZ2UgfHwgREVGQVVMVF9FRElUT1JfTEFOR1VBR0U7XHJcbiAgICAgICAgY29uc3QgYnVuZGxlTmFtZSA9IGN1cnJlbnROZXh1c1NldHRpbmdzLmJ1bmRsZU5hbWUgfHwgJyc7XHJcbiAgICAgICAgbG9nSTE4blN0ZXAoJ3JlZnJlc2gtc2NlbmU6c3RhcnQnLCB7IGJ1bmRsZU5hbWUsIGxhbmd1YWdlIH0pO1xyXG4gICAgICAgIGNvbnN0IHRyYW5zbGF0aW9ucyA9IHJlYWRJMThuRmlsZShidW5kbGVOYW1lLCBsYW5ndWFnZSk7XHJcbiAgICAgICAgbG9nSTE4blN0ZXAoJ3JlZnJlc2gtc2NlbmU6dHJhbnNsYXRpb25zLXJlYWR5Jywge1xyXG4gICAgICAgICAgICBidW5kbGVOYW1lLFxyXG4gICAgICAgICAgICBsYW5ndWFnZSxcclxuICAgICAgICAgICAgY291bnQ6IE9iamVjdC5rZXlzKHRyYW5zbGF0aW9ucykubGVuZ3RoLFxyXG4gICAgICAgIH0pO1xyXG4gICAgICAgIGF3YWl0IEVkaXRvci5NZXNzYWdlLnJlcXVlc3QoJ3NjZW5lJywgJ2V4ZWN1dGUtc2NlbmUtc2NyaXB0Jywge1xyXG4gICAgICAgICAgICBuYW1lOiBQQUNLQUdFX05BTUUsXHJcbiAgICAgICAgICAgIG1ldGhvZDogJ3JlZnJlc2hJMThuQ29tcG9uZW50cycsXHJcbiAgICAgICAgICAgIGFyZ3M6IFt0cmFuc2xhdGlvbnNdLFxyXG4gICAgICAgIH0pO1xyXG4gICAgICAgIGxvZ0kxOG5TdGVwKCdyZWZyZXNoLXNjZW5lOmRvbmUnLCB7IGJ1bmRsZU5hbWUsIGxhbmd1YWdlIH0pO1xyXG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcclxuICAgICAgICBjb25zb2xlLndhcm4oYFske1BBQ0tBR0VfTkFNRX1dIEZhaWxlZCB0byByZWZyZXNoIGkxOG4gbGFiZWxzIGluIHNjZW5lOmAsIGVycm9yKTtcclxuICAgIH1cclxufVxyXG5cclxuZnVuY3Rpb24gc2NoZWR1bGVSZWZyZXNoSTE4bkNvbXBvbmVudHNJblNjZW5lKGRlbGF5ID0gNTAwKTogdm9pZCB7XHJcbiAgICBzZXRUaW1lb3V0KCgpID0+IHtcclxuICAgICAgICB2b2lkIHJlZnJlc2hJMThuQ29tcG9uZW50c0luU2NlbmUoKTtcclxuICAgIH0sIGRlbGF5KTtcclxufVxyXG5cclxuZnVuY3Rpb24gaXNTYW1lUmVzb2x1dGlvbihhOiB1bmtub3duLCBiOiBEZXNpZ25SZXNvbHV0aW9uKTogYm9vbGVhbiB7XHJcbiAgICBpZiAoIWEgfHwgdHlwZW9mIGEgIT09ICdvYmplY3QnKSByZXR1cm4gZmFsc2U7XHJcblxyXG4gICAgY29uc3QgcmVjb3JkID0gYSBhcyBQYXJ0aWFsPERlc2lnblJlc29sdXRpb24+O1xyXG4gICAgcmV0dXJuICEhcmVjb3JkLmZpdFdpZHRoID09PSBiLmZpdFdpZHRoXHJcbiAgICAgICAgJiYgISFyZWNvcmQuZml0SGVpZ2h0ID09PSBiLmZpdEhlaWdodFxyXG4gICAgICAgICYmIE51bWJlcihyZWNvcmQud2lkdGgpID09PSBiLndpZHRoXHJcbiAgICAgICAgJiYgTnVtYmVyKHJlY29yZC5oZWlnaHQpID09PSBiLmhlaWdodDtcclxufVxyXG5cclxuYXN5bmMgZnVuY3Rpb24gcXVlcnlEZXNpZ25SZXNvbHV0aW9uKHJlYXNvbjogc3RyaW5nKTogUHJvbWlzZTx1bmtub3duPiB7XHJcbiAgICB0cnkge1xyXG4gICAgICAgIGNvbnN0IHZhbHVlID0gYXdhaXQgRWRpdG9yLk1lc3NhZ2UucmVxdWVzdCgncHJvamVjdCcsICdxdWVyeS1jb25maWcnLCAncHJvamVjdCcsICdnZW5lcmFsLmRlc2lnblJlc29sdXRpb24nKTtcclxuICAgICAgICBsb2dTdGVwKCdxdWVyeURlc2lnblJlc29sdXRpb246cmVzdWx0JywgeyByZWFzb24sIHZhbHVlIH0pO1xyXG4gICAgICAgIHJldHVybiB2YWx1ZTtcclxuICAgIH0gY2F0Y2ggKGVycm9yKSB7XHJcbiAgICAgICAgbG9nU3RlcCgncXVlcnlEZXNpZ25SZXNvbHV0aW9uOmVycm9yJywgeyByZWFzb24sIGVycm9yIH0pO1xyXG4gICAgICAgIHJldHVybiB1bmRlZmluZWQ7XHJcbiAgICB9XHJcbn1cclxuXHJcbmFzeW5jIGZ1bmN0aW9uIHNhdmVDdXJyZW50U2NlbmUocmVhc29uOiBzdHJpbmcpOiBQcm9taXNlPGJvb2xlYW4+IHtcclxuICAgIGxvZ1N0ZXAoJ3NhdmVDdXJyZW50U2NlbmU6c3RhcnQnLCB7IHJlYXNvbiwgbWVzc2FnZTogU0NFTkVfU0FWRV9NRVNTQUdFIH0pO1xyXG5cclxuICAgIHRyeSB7XHJcbiAgICAgICAgbG9nU3RlcCgnc2F2ZUN1cnJlbnRTY2VuZTpyZXF1ZXN0JywgeyByZWFzb24sIG1lc3NhZ2U6IFNDRU5FX1NBVkVfTUVTU0FHRSB9KTtcclxuICAgICAgICBjb25zdCByZXN1bHQgPSBhd2FpdCBFZGl0b3IuTWVzc2FnZS5yZXF1ZXN0KCdzY2VuZScsIFNDRU5FX1NBVkVfTUVTU0FHRSk7XHJcbiAgICAgICAgbG9nU3RlcCgnc2F2ZUN1cnJlbnRTY2VuZTpyZXN1bHQnLCB7IHJlYXNvbiwgbWVzc2FnZTogU0NFTkVfU0FWRV9NRVNTQUdFLCByZXN1bHQgfSk7XHJcbiAgICAgICAgcmV0dXJuIHRydWU7XHJcbiAgICB9IGNhdGNoIChlcnJvcikge1xyXG4gICAgICAgIGxvZ1N0ZXAoJ3NhdmVDdXJyZW50U2NlbmU6ZXJyb3InLCB7IHJlYXNvbiwgbWVzc2FnZTogU0NFTkVfU0FWRV9NRVNTQUdFLCBlcnJvciB9KTtcclxuICAgIH1cclxuXHJcbiAgICBjb25zb2xlLndhcm4oYFske1BBQ0tBR0VfTkFNRX1dIEZhaWxlZCB0byBzYXZlIGN1cnJlbnQgc2NlbmUgYmVmb3JlIGFwcGx5aW5nIGRlc2lnbiByZXNvbHV0aW9uLmApO1xyXG4gICAgcmV0dXJuIGZhbHNlO1xyXG59XHJcblxyXG5mdW5jdGlvbiByZWFkRHVtcFZhbHVlPFQgPSB1bmtub3duPihkdW1wOiB1bmtub3duKTogVCB8IHVuZGVmaW5lZCB7XHJcbiAgICBpZiAoZHVtcCAmJiB0eXBlb2YgZHVtcCA9PT0gJ29iamVjdCcgJiYgJ3ZhbHVlJyBpbiBkdW1wKSB7XHJcbiAgICAgICAgcmV0dXJuIChkdW1wIGFzIHsgdmFsdWU/OiBUIH0pLnZhbHVlO1xyXG4gICAgfVxyXG5cclxuICAgIHJldHVybiBkdW1wIGFzIFQgfCB1bmRlZmluZWQ7XHJcbn1cclxuXHJcbmZ1bmN0aW9uIGlzTmV4dXNTZXR0aW5nc0NvbXBvbmVudChjb21wOiBEdW1wUHJvcGVydHkpOiBib29sZWFuIHtcclxuICAgIGNvbnN0IHZhbHVlID0gY29tcC52YWx1ZTtcclxuICAgIGlmICghdmFsdWUgfHwgdHlwZW9mIHZhbHVlICE9PSAnb2JqZWN0JykgcmV0dXJuIGZhbHNlO1xyXG5cclxuICAgIGNvbnN0IG5hbWUgPSByZWFkRHVtcFZhbHVlKCh2YWx1ZSBhcyBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPikubmFtZSk7XHJcbiAgICByZXR1cm4gbmFtZSA9PT0gQ09NUE9ORU5UX05BTUVcclxuICAgICAgICB8fCBuYW1lID09PSBMRUdBQ1lfQ09NUE9ORU5UX05BTUVcclxuICAgICAgICB8fCBjb21wLm5hbWUgPT09IENPTVBPTkVOVF9OQU1FXHJcbiAgICAgICAgfHwgY29tcC5uYW1lID09PSBMRUdBQ1lfQ09NUE9ORU5UX05BTUVcclxuICAgICAgICB8fCAnb3JpZW50YXRpb24nIGluIHZhbHVlXHJcbiAgICAgICAgfHwgJ19vcmllbnRhdGlvbicgaW4gdmFsdWU7XHJcbn1cclxuXHJcbmZ1bmN0aW9uIGZpbmROZXh1c1NldHRpbmdzKHJvb3Q6IER1bXBOb2RlIHwgdW5kZWZpbmVkKTogRHVtcFByb3BlcnR5IHwgdW5kZWZpbmVkIHtcclxuICAgIGlmICghcm9vdCkgcmV0dXJuIHVuZGVmaW5lZDtcclxuXHJcbiAgICBjb25zdCBjb21wcyA9IHJvb3QuX19jb21wc19fID8/IFtdO1xyXG4gICAgY29uc3QgbWF0Y2hlZCA9IGNvbXBzLmZpbmQoaXNOZXh1c1NldHRpbmdzQ29tcG9uZW50KTtcclxuICAgIGlmIChtYXRjaGVkKSByZXR1cm4gbWF0Y2hlZDtcclxuXHJcbiAgICBmb3IgKGNvbnN0IGNoaWxkIG9mIHJvb3QuY2hpbGRyZW4gPz8gW10pIHtcclxuICAgICAgICBjb25zdCByZXN1bHQgPSBmaW5kTmV4dXNTZXR0aW5ncyhjaGlsZCk7XHJcbiAgICAgICAgaWYgKHJlc3VsdCkgcmV0dXJuIHJlc3VsdDtcclxuICAgIH1cclxuXHJcbiAgICByZXR1cm4gdW5kZWZpbmVkO1xyXG59XHJcblxyXG5mdW5jdGlvbiBzZXR0aW5nc0Zyb21Db21wb25lbnQoY29tcDogRHVtcFByb3BlcnR5KTogTmV4dXNTZXR0aW5nc0RhdGEgfCB1bmRlZmluZWQge1xyXG4gICAgY29uc3QgdmFsdWUgPSBjb21wLnZhbHVlO1xyXG4gICAgaWYgKCF2YWx1ZSB8fCB0eXBlb2YgdmFsdWUgIT09ICdvYmplY3QnKSByZXR1cm4gdW5kZWZpbmVkO1xyXG5cclxuICAgIGNvbnN0IHJlY29yZCA9IHZhbHVlIGFzIFJlY29yZDxzdHJpbmcsIHVua25vd24+O1xyXG4gICAgaWYgKCEoJ29yaWVudGF0aW9uJyBpbiByZWNvcmQpICYmICEoJ19vcmllbnRhdGlvbicgaW4gcmVjb3JkKSkgcmV0dXJuIHVuZGVmaW5lZDtcclxuXHJcbiAgICBjb25zdCBvcmllbnRhdGlvbiA9IE51bWJlcihyZWFkRHVtcFZhbHVlKHJlY29yZC5vcmllbnRhdGlvbikgPz8gcmVhZER1bXBWYWx1ZShyZWNvcmQuX29yaWVudGF0aW9uKSA/PyAwKTtcclxuICAgIGNvbnN0IGJ1bmRsZU5hbWUgPSBTdHJpbmcocmVhZER1bXBWYWx1ZShyZWNvcmQuYnVuZGxlTmFtZSkgPz8gcmVhZER1bXBWYWx1ZShyZWNvcmQuX2J1bmRsZU5hbWUpID8/ICcnKTtcclxuICAgIHJldHVybiB7XHJcbiAgICAgICAgYnVuZGxlTmFtZSxcclxuICAgICAgICBlZGl0b3JMYW5ndWFnZTogY3VycmVudE5leHVzU2V0dGluZ3MuZWRpdG9yTGFuZ3VhZ2UgfHwgREVGQVVMVF9FRElUT1JfTEFOR1VBR0UsXHJcbiAgICAgICAgb3JpZW50YXRpb24sXHJcbiAgICB9O1xyXG59XHJcblxyXG5mdW5jdGlvbiByZXNvbHV0aW9uRnJvbVNldHRpbmdzKHNldHRpbmdzOiBOZXh1c1NldHRpbmdzRGF0YSk6IERlc2lnblJlc29sdXRpb24ge1xyXG4gICAgcmV0dXJuIHNldHRpbmdzLm9yaWVudGF0aW9uID09PSAxID8gUE9SVFJBSVQgOiBMQU5EU0NBUEU7XHJcbn1cclxuXHJcbmZ1bmN0aW9uIHVwZGF0ZUN1cnJlbnROZXh1c1NldHRpbmdzKHNldHRpbmdzOiBQYXJ0aWFsPE5leHVzU2V0dGluZ3NEYXRhPik6IE5leHVzU2V0dGluZ3NEYXRhIHtcclxuICAgIGNvbnN0IHByZXZpb3VzQnVuZGxlTmFtZSA9IGN1cnJlbnROZXh1c1NldHRpbmdzLmJ1bmRsZU5hbWU7XHJcbiAgICBjb25zdCBwcmV2aW91c0VkaXRvckxhbmd1YWdlID0gY3VycmVudE5leHVzU2V0dGluZ3MuZWRpdG9yTGFuZ3VhZ2U7XHJcblxyXG4gICAgY3VycmVudE5leHVzU2V0dGluZ3MgPSB7XHJcbiAgICAgICAgYnVuZGxlTmFtZTogc2V0dGluZ3MuYnVuZGxlTmFtZSA/PyBjdXJyZW50TmV4dXNTZXR0aW5ncy5idW5kbGVOYW1lLFxyXG4gICAgICAgIGVkaXRvckxhbmd1YWdlOiAoc2V0dGluZ3MuZWRpdG9yTGFuZ3VhZ2UgPz8gY3VycmVudE5leHVzU2V0dGluZ3MuZWRpdG9yTGFuZ3VhZ2UpIHx8IERFRkFVTFRfRURJVE9SX0xBTkdVQUdFLFxyXG4gICAgICAgIG9yaWVudGF0aW9uOiBOdW1iZXIoc2V0dGluZ3Mub3JpZW50YXRpb24gPz8gY3VycmVudE5leHVzU2V0dGluZ3Mub3JpZW50YXRpb24gPz8gMCksXHJcbiAgICB9O1xyXG4gICAgaWYgKFxyXG4gICAgICAgIGN1cnJlbnROZXh1c1NldHRpbmdzLmJ1bmRsZU5hbWUgIT09IHByZXZpb3VzQnVuZGxlTmFtZVxyXG4gICAgICAgIHx8IGN1cnJlbnROZXh1c1NldHRpbmdzLmVkaXRvckxhbmd1YWdlICE9PSBwcmV2aW91c0VkaXRvckxhbmd1YWdlXHJcbiAgICApIHtcclxuICAgICAgICBpMThuUmV2aXNpb24rKztcclxuICAgIH1cclxuICAgIGxvZ0kxOG5TdGVwKCdzZXR0aW5nczp1cGRhdGUnLCBjdXJyZW50TmV4dXNTZXR0aW5ncyk7XHJcbiAgICByZXR1cm4gY3VycmVudE5leHVzU2V0dGluZ3M7XHJcbn1cclxuXHJcbmFzeW5jIGZ1bmN0aW9uIGxvYWRFZGl0b3JMYW5ndWFnZSgpOiBQcm9taXNlPHN0cmluZz4ge1xyXG4gICAgdHJ5IHtcclxuICAgICAgICBjb25zdCB2YWx1ZSA9IGF3YWl0IEVkaXRvci5Qcm9maWxlLmdldFByb2plY3QoUEFDS0FHRV9OQU1FLCBFRElUT1JfTEFOR1VBR0VfUFJPRklMRV9LRVksICdwcm9qZWN0Jyk7XHJcbiAgICAgICAgaWYgKHR5cGVvZiB2YWx1ZSA9PT0gJ3N0cmluZycgJiYgdmFsdWUudHJpbSgpKSB7XHJcbiAgICAgICAgICAgIHJldHVybiB2YWx1ZS50cmltKCk7XHJcbiAgICAgICAgfVxyXG4gICAgfSBjYXRjaCAoZXJyb3IpIHtcclxuICAgICAgICBsb2dJMThuU3RlcCgnbG9hZC1lZGl0b3ItbGFuZ3VhZ2U6ZXJyb3InLCBlcnJvcik7XHJcbiAgICB9XHJcblxyXG4gICAgcmV0dXJuIERFRkFVTFRfRURJVE9SX0xBTkdVQUdFO1xyXG59XHJcblxyXG5hc3luYyBmdW5jdGlvbiBpbml0aWFsaXplRWRpdG9yTGFuZ3VhZ2UoKTogUHJvbWlzZTx2b2lkPiB7XHJcbiAgICBjb25zdCBlZGl0b3JMYW5ndWFnZSA9IGF3YWl0IGxvYWRFZGl0b3JMYW5ndWFnZSgpO1xyXG4gICAgY29uc3QgbGFuZ3VhZ2VzID0gYXdhaXQgbG9hZEkxOG5MYW5ndWFnZXMoKTtcclxuICAgIGN1cnJlbnRJMThuTGFuZ3VhZ2VzID0gbm9ybWFsaXplTGFuZ3VhZ2VzKFsuLi5sYW5ndWFnZXMsIGVkaXRvckxhbmd1YWdlXSk7XHJcbiAgICBjb25zdCBuZXh0RWRpdG9yTGFuZ3VhZ2UgPSBjdXJyZW50STE4bkxhbmd1YWdlcy5pbmNsdWRlcyhlZGl0b3JMYW5ndWFnZSkgPyBlZGl0b3JMYW5ndWFnZSA6IGN1cnJlbnRJMThuTGFuZ3VhZ2VzWzBdO1xyXG4gICAgdXBkYXRlQ3VycmVudE5leHVzU2V0dGluZ3MoeyBlZGl0b3JMYW5ndWFnZTogbmV4dEVkaXRvckxhbmd1YWdlIH0pO1xyXG59XHJcblxyXG5hc3luYyBmdW5jdGlvbiBzYXZlRWRpdG9yTGFuZ3VhZ2UoZWRpdG9yTGFuZ3VhZ2U6IHN0cmluZyk6IFByb21pc2U8c3RyaW5nPiB7XHJcbiAgICBjb25zdCB2YWx1ZSA9IGVkaXRvckxhbmd1YWdlLnRyaW0oKSB8fCBERUZBVUxUX0VESVRPUl9MQU5HVUFHRTtcclxuICAgIGlmICghY3VycmVudEkxOG5MYW5ndWFnZXMuaW5jbHVkZXModmFsdWUpKSB7XHJcbiAgICAgICAgY3VycmVudEkxOG5MYW5ndWFnZXMgPSBub3JtYWxpemVMYW5ndWFnZXMoWy4uLmN1cnJlbnRJMThuTGFuZ3VhZ2VzLCB2YWx1ZV0pO1xyXG4gICAgICAgIGF3YWl0IHNhdmVJMThuTGFuZ3VhZ2VzKGN1cnJlbnRJMThuTGFuZ3VhZ2VzKTtcclxuICAgIH1cclxuXHJcbiAgICBhd2FpdCBFZGl0b3IuUHJvZmlsZS5zZXRQcm9qZWN0KFBBQ0tBR0VfTkFNRSwgRURJVE9SX0xBTkdVQUdFX1BST0ZJTEVfS0VZLCB2YWx1ZSwgJ3Byb2plY3QnKTtcclxuICAgIHVwZGF0ZUN1cnJlbnROZXh1c1NldHRpbmdzKHsgZWRpdG9yTGFuZ3VhZ2U6IHZhbHVlIH0pO1xyXG4gICAgcmV0dXJuIHZhbHVlO1xyXG59XHJcblxyXG5hc3luYyBmdW5jdGlvbiBsb2FkSTE4bkxhbmd1YWdlcygpOiBQcm9taXNlPHN0cmluZ1tdPiB7XHJcbiAgICB0cnkge1xyXG4gICAgICAgIGNvbnN0IHZhbHVlID0gYXdhaXQgRWRpdG9yLlByb2ZpbGUuZ2V0UHJvamVjdChQQUNLQUdFX05BTUUsIEkxOE5fTEFOR1VBR0VTX1BST0ZJTEVfS0VZLCAncHJvamVjdCcpO1xyXG4gICAgICAgIGlmIChBcnJheS5pc0FycmF5KHZhbHVlKSkge1xyXG4gICAgICAgICAgICByZXR1cm4gbm9ybWFsaXplTGFuZ3VhZ2VzKHZhbHVlKTtcclxuICAgICAgICB9XHJcbiAgICB9IGNhdGNoIChlcnJvcikge1xyXG4gICAgICAgIGxvZ0kxOG5TdGVwKCdsb2FkLWkxOG4tbGFuZ3VhZ2VzOmVycm9yJywgZXJyb3IpO1xyXG4gICAgfVxyXG5cclxuICAgIHJldHVybiBub3JtYWxpemVMYW5ndWFnZXMoYXZhaWxhYmxlRWRpdG9yTGFuZ3VhZ2VzKCkpO1xyXG59XHJcblxyXG5hc3luYyBmdW5jdGlvbiBzYXZlSTE4bkxhbmd1YWdlcyhsYW5ndWFnZXM6IHN0cmluZ1tdKTogUHJvbWlzZTxzdHJpbmdbXT4ge1xyXG4gICAgY29uc3QgdmFsdWVzID0gbm9ybWFsaXplTGFuZ3VhZ2VzKGxhbmd1YWdlcyk7XHJcbiAgICBjdXJyZW50STE4bkxhbmd1YWdlcyA9IHZhbHVlcztcclxuICAgIGF3YWl0IEVkaXRvci5Qcm9maWxlLnNldFByb2plY3QoUEFDS0FHRV9OQU1FLCBJMThOX0xBTkdVQUdFU19QUk9GSUxFX0tFWSwgdmFsdWVzLCAncHJvamVjdCcpO1xyXG4gICAgcmV0dXJuIHZhbHVlcztcclxufVxyXG5cclxuYXN5bmMgZnVuY3Rpb24gd2FpdFNjZW5lUmVhZHkobWF4UmV0cnkgPSAyMCk6IFByb21pc2U8Ym9vbGVhbj4ge1xyXG4gICAgbG9nU3RlcCgnd2FpdFNjZW5lUmVhZHk6c3RhcnQnLCB7IG1heFJldHJ5IH0pO1xyXG5cclxuICAgIGZvciAobGV0IGkgPSAwOyBpIDwgbWF4UmV0cnk7IGkrKykge1xyXG4gICAgICAgIHRyeSB7XHJcbiAgICAgICAgICAgIGNvbnN0IHJlYWR5ID0gYXdhaXQgRWRpdG9yLk1lc3NhZ2UucmVxdWVzdCgnc2NlbmUnLCAncXVlcnktaXMtcmVhZHknKTtcclxuICAgICAgICAgICAgbG9nU3RlcCgnd2FpdFNjZW5lUmVhZHk6cXVlcnknLCB7IHJldHJ5OiBpICsgMSwgcmVhZHkgfSk7XHJcbiAgICAgICAgICAgIGlmIChyZWFkeSkge1xyXG4gICAgICAgICAgICAgICAgbG9nU3RlcCgnd2FpdFNjZW5lUmVhZHk6cmVhZHknLCB7IHJldHJ5OiBpICsgMSB9KTtcclxuICAgICAgICAgICAgICAgIHJldHVybiB0cnVlO1xyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfSBjYXRjaCAoZXJyb3IpIHtcclxuICAgICAgICAgICAgbG9nU3RlcCgnd2FpdFNjZW5lUmVhZHk6ZXJyb3InLCB7IHJldHJ5OiBpICsgMSwgZXJyb3IgfSk7XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBhd2FpdCBuZXcgUHJvbWlzZSgocmVzb2x2ZSkgPT4gc2V0VGltZW91dChyZXNvbHZlLCAxMDApKTtcclxuICAgIH1cclxuXHJcbiAgICByZXR1cm4gZmFsc2U7XHJcbn1cclxuXHJcbmFzeW5jIGZ1bmN0aW9uIGFwcGx5RGVzaWduUmVzb2x1dGlvbihcclxuICAgIHJlc29sdXRpb246IERlc2lnblJlc29sdXRpb24sXHJcbiAgICByZWFzb246IHN0cmluZyxcclxuICAgIG9wdGlvbnM6IEFwcGx5RGVzaWduUmVzb2x1dGlvbk9wdGlvbnMgPSB7fSxcclxuKTogUHJvbWlzZTx2b2lkPiB7XHJcbiAgICBsb2dTdGVwKCdhcHBseURlc2lnblJlc29sdXRpb246cmVxdWVzdCcsIHsgcmVhc29uLCByZXNvbHV0aW9uLCBvcHRpb25zIH0pO1xyXG5cclxuICAgIGNvbnN0IGtleSA9IHJlc29sdXRpb25LZXkocmVzb2x1dGlvbik7XHJcbiAgICBpZiAoIW9wdGlvbnMuZm9yY2UgJiYgbGFzdEFwcGxpZWRSZXNvbHV0aW9uS2V5ID09PSBrZXkpIHtcclxuICAgICAgICBsb2dTdGVwKCdhcHBseURlc2lnblJlc29sdXRpb246ZHVwbGljYXRlLXN0aWxsLWFwcGx5JywgeyByZWFzb24sIHJlc29sdXRpb24gfSk7XHJcbiAgICB9XHJcblxyXG4gICAgY29uc3QgYmVmb3JlID0gYXdhaXQgcXVlcnlEZXNpZ25SZXNvbHV0aW9uKGAke3JlYXNvbn06YmVmb3JlYCk7XHJcbiAgICBjb25zdCBjaGFuZ2VkID0gIWlzU2FtZVJlc29sdXRpb24oYmVmb3JlLCByZXNvbHV0aW9uKTtcclxuICAgIGxvZ1N0ZXAoJ2FwcGx5RGVzaWduUmVzb2x1dGlvbjpjaGFuZ2UtY2hlY2snLCB7IHJlYXNvbiwgYmVmb3JlLCByZXNvbHV0aW9uLCBjaGFuZ2VkIH0pO1xyXG5cclxuICAgIGlmICghb3B0aW9ucy5mb3JjZSAmJiAhY2hhbmdlZCkge1xyXG4gICAgICAgIGxhc3RBcHBsaWVkUmVzb2x1dGlvbktleSA9IGtleTtcclxuICAgICAgICBsb2dTdGVwKCdhcHBseURlc2lnblJlc29sdXRpb246c2tpcC11bmNoYW5nZWQnLCB7IHJlYXNvbiwgcmVzb2x1dGlvbiB9KTtcclxuICAgICAgICBpZiAob3B0aW9ucy5yZWZyZXNoU2NlbmVXaGVuVW5jaGFuZ2VkICYmIG9wdGlvbnMucmVsb2FkU2NlbmUgIT09IGZhbHNlKSB7XHJcbiAgICAgICAgICAgIGF3YWl0IHJlZnJlc2hEZXNpZ25SZXNvbHV0aW9uSW5TY2VuZShyZXNvbHV0aW9uLCAndW5jaGFuZ2VkLXJlc29sdXRpb24nKTtcclxuICAgICAgICB9XHJcbiAgICAgICAgcmV0dXJuO1xyXG4gICAgfVxyXG5cclxuICAgIGNvbnN0IG9rID0gYXdhaXQgRWRpdG9yLk1lc3NhZ2UucmVxdWVzdCgncHJvamVjdCcsICdzZXQtY29uZmlnJywgJ3Byb2plY3QnLCAnZ2VuZXJhbC5kZXNpZ25SZXNvbHV0aW9uJywgcmVzb2x1dGlvbik7XHJcbiAgICBsb2dTdGVwKCdhcHBseURlc2lnblJlc29sdXRpb246cmVzdWx0JywgeyByZWFzb24sIHJlc29sdXRpb24sIG9rIH0pO1xyXG5cclxuICAgIGlmICghb2spIHtcclxuICAgICAgICBjb25zb2xlLndhcm4oYFske1BBQ0tBR0VfTkFNRX1dIEZhaWxlZCB0byBhcHBseSBkZXNpZ24gcmVzb2x1dGlvbi5gKTtcclxuICAgICAgICByZXR1cm47XHJcbiAgICB9XHJcblxyXG4gICAgbGFzdEFwcGxpZWRSZXNvbHV0aW9uS2V5ID0ga2V5O1xyXG4gICAgYXdhaXQgcXVlcnlEZXNpZ25SZXNvbHV0aW9uKGAke3JlYXNvbn06YWZ0ZXJgKTtcclxuXHJcbiAgICBpZiAob3B0aW9ucy5yZWxvYWRTY2VuZSAhPT0gZmFsc2UgJiYgKGNoYW5nZWQgfHwgb3B0aW9ucy5yZWZyZXNoU2NlbmVXaGVuVW5jaGFuZ2VkKSkge1xyXG4gICAgICAgIGF3YWl0IHJlZnJlc2hEZXNpZ25SZXNvbHV0aW9uSW5TY2VuZShyZXNvbHV0aW9uLCAnYXBwbGllZC1yZXNvbHV0aW9uJyk7XHJcbiAgICB9IGVsc2UgaWYgKCFjaGFuZ2VkKSB7XHJcbiAgICAgICAgbG9nU3RlcCgnYXBwbHlEZXNpZ25SZXNvbHV0aW9uOnNraXAtc29mdC1yZWxvYWQtdW5jaGFuZ2VkJywgeyByZWFzb24gfSk7XHJcbiAgICB9IGVsc2Uge1xyXG4gICAgICAgIGxvZ1N0ZXAoJ2FwcGx5RGVzaWduUmVzb2x1dGlvbjpza2lwLXNvZnQtcmVsb2FkJywgeyByZWFzb24gfSk7XHJcbiAgICB9XHJcbn1cclxuXHJcbmFzeW5jIGZ1bmN0aW9uIGFwcGx5TmV4dXNTZXR0aW5ncyhzZXR0aW5nczogTmV4dXNTZXR0aW5nc0RhdGEsIHJlYXNvbjogc3RyaW5nLCBvcHRpb25zOiBBcHBseURlc2lnblJlc29sdXRpb25PcHRpb25zID0ge30pOiBQcm9taXNlPHZvaWQ+IHtcclxuICAgIGNvbnN0IG5leHQgPSB1cGRhdGVDdXJyZW50TmV4dXNTZXR0aW5ncyhzZXR0aW5ncyk7XHJcbiAgICBhd2FpdCBhcHBseURlc2lnblJlc29sdXRpb24ocmVzb2x1dGlvbkZyb21TZXR0aW5ncyhuZXh0KSwgcmVhc29uLCBvcHRpb25zKTtcclxuICAgIGF3YWl0IHJlZnJlc2hJMThuQ29tcG9uZW50c0luU2NlbmUoKTtcclxuICAgIHNjaGVkdWxlUmVmcmVzaEkxOG5Db21wb25lbnRzSW5TY2VuZSgpO1xyXG59XHJcblxyXG5mdW5jdGlvbiByZWFkSnNvbkZpbGU8VCA9IHVua25vd24+KGZpbGU6IHN0cmluZyk6IFQgfCB1bmRlZmluZWQge1xyXG4gICAgbG9nU3RlcCgncmVhZEpzb25GaWxlOnN0YXJ0JywgeyBmaWxlIH0pO1xyXG5cclxuICAgIHRyeSB7XHJcbiAgICAgICAgY29uc3QgZGF0YSA9IEpTT04ucGFyc2UocmVhZEZpbGVTeW5jKGZpbGUsICd1dGY4JykpIGFzIFQ7XHJcbiAgICAgICAgbG9nU3RlcCgncmVhZEpzb25GaWxlOnN1Y2Nlc3MnLCB7IGZpbGUgfSk7XHJcbiAgICAgICAgcmV0dXJuIGRhdGE7XHJcbiAgICB9IGNhdGNoIChlcnJvcikge1xyXG4gICAgICAgIGxvZ1N0ZXAoJ3JlYWRKc29uRmlsZTplcnJvcicsIHsgZmlsZSwgZXJyb3IgfSk7XHJcbiAgICAgICAgcmV0dXJuIHVuZGVmaW5lZDtcclxuICAgIH1cclxufVxyXG5cclxuZnVuY3Rpb24gcmVhZEkxOG5GaWxlKGJ1bmRsZU5hbWU6IHN0cmluZywgbGFuZ3VhZ2U6IHN0cmluZyk6IFJlY29yZDxzdHJpbmcsIHN0cmluZz4ge1xyXG4gICAgbG9nSTE4blN0ZXAoJ3JlYWQtZmlsZTpzdGFydCcsIHsgYnVuZGxlTmFtZSwgbGFuZ3VhZ2UgfSk7XHJcbiAgICBjb25zdCBsYW5ndWFnZU5hbWVzID0gbGFuZ3VhZ2VQYXRoTmFtZXMobGFuZ3VhZ2UpO1xyXG4gICAgY29uc3QgY2FuZGlkYXRlczogc3RyaW5nW10gPSBbXTtcclxuXHJcbiAgICBmb3IgKGNvbnN0IGxhbmcgb2YgbGFuZ3VhZ2VOYW1lcykge1xyXG4gICAgICAgIGNhbmRpZGF0ZXMucHVzaCguLi5sYW5ndWFnZUJ1bmRsZUZpbGVzKGxhbmcsICdjb21tb24nKSk7XHJcbiAgICAgICAgaWYgKGJ1bmRsZU5hbWUpIHtcclxuICAgICAgICAgICAgY2FuZGlkYXRlcy5wdXNoKC4uLmxhbmd1YWdlQnVuZGxlRmlsZXMobGFuZywgYnVuZGxlTmFtZSkpO1xyXG4gICAgICAgIH1cclxuICAgIH1cclxuXHJcbiAgICBjb25zdCByZXN1bHQ6IFJlY29yZDxzdHJpbmcsIHN0cmluZz4gPSB7fTtcclxuICAgIGZvciAoY29uc3QgZmlsZSBvZiB1bmlxdWUoY2FuZGlkYXRlcykpIHtcclxuICAgICAgICBpZiAoIWV4aXN0c1N5bmMoZmlsZSkpIHtcclxuICAgICAgICAgICAgbG9nSTE4blN0ZXAoJ3JlYWQtZmlsZTptaXNzaW5nJywgeyBmaWxlIH0pO1xyXG4gICAgICAgICAgICBjb250aW51ZTtcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGNvbnN0IGRhdGEgPSByZWFkSnNvbkZpbGU8UmVjb3JkPHN0cmluZywgdW5rbm93bj4+KGZpbGUpO1xyXG4gICAgICAgIGlmICghZGF0YSkge1xyXG4gICAgICAgICAgICBsb2dJMThuU3RlcCgncmVhZC1maWxlOmludmFsaWQtanNvbicsIHsgZmlsZSB9KTtcclxuICAgICAgICAgICAgY29udGludWU7XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBsZXQgY291bnQgPSAwO1xyXG4gICAgICAgIGZvciAoY29uc3QgW2tleSwgdmFsdWVdIG9mIE9iamVjdC5lbnRyaWVzKGRhdGEpKSB7XHJcbiAgICAgICAgICAgIGlmICh0eXBlb2YgdmFsdWUgPT09ICdzdHJpbmcnKSB7XHJcbiAgICAgICAgICAgICAgICByZXN1bHRba2V5XSA9IHZhbHVlO1xyXG4gICAgICAgICAgICAgICAgY291bnQrKztcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuICAgICAgICBsb2dJMThuU3RlcCgncmVhZC1maWxlOmxvYWRlZCcsIHsgZmlsZSwgY291bnQgfSk7XHJcbiAgICB9XHJcbiAgICBsb2dJMThuU3RlcCgncmVhZC1maWxlOmRvbmUnLCB7IGJ1bmRsZU5hbWUsIGxhbmd1YWdlLCBjb3VudDogT2JqZWN0LmtleXMocmVzdWx0KS5sZW5ndGggfSk7XHJcbiAgICByZXR1cm4gcmVzdWx0O1xyXG59XHJcblxyXG5mdW5jdGlvbiBsYW5ndWFnZVBhdGhOYW1lcyhsYW5ndWFnZTogc3RyaW5nKTogc3RyaW5nW10ge1xyXG4gICAgY29uc3QgbmFtZXMgPSBbbGFuZ3VhZ2VdO1xyXG4gICAgaWYgKGxhbmd1YWdlLmluY2x1ZGVzKCdfJykpIG5hbWVzLnB1c2gobGFuZ3VhZ2UucmVwbGFjZSgvXy9nLCAnLScpKTtcclxuICAgIGlmIChsYW5ndWFnZS5pbmNsdWRlcygnLScpKSBuYW1lcy5wdXNoKGxhbmd1YWdlLnJlcGxhY2UoLy0vZywgJ18nKSk7XHJcbiAgICByZXR1cm4gdW5pcXVlKG5hbWVzLmZpbHRlcihCb29sZWFuKSk7XHJcbn1cclxuXHJcbmZ1bmN0aW9uIGxhbmd1YWdlQnVuZGxlRmlsZXMobGFuZ3VhZ2U6IHN0cmluZywgYnVuZGxlTmFtZTogc3RyaW5nKTogc3RyaW5nW10ge1xyXG4gICAgY29uc3Qgcm9vdCA9IGpvaW4oRWRpdG9yLlByb2plY3QucGF0aCwgJ2Fzc2V0cycsICdsYW5ndWFnZXMnLCBsYW5ndWFnZSwgYnVuZGxlTmFtZSk7XHJcbiAgICByZXR1cm4gW1xyXG4gICAgICAgIGAke3Jvb3R9Lmpzb25gLFxyXG4gICAgICAgIGpvaW4ocm9vdCwgYCR7bGFuZ3VhZ2V9Lmpzb25gKSxcclxuICAgICAgICBqb2luKHJvb3QsIGAke2xhbmd1YWdlLnJlcGxhY2UoLy0vZywgJ18nKX0uanNvbmApLFxyXG4gICAgICAgIGpvaW4ocm9vdCwgJ2luZGV4Lmpzb24nKSxcclxuICAgIF07XHJcbn1cclxuXHJcbmZ1bmN0aW9uIGF2YWlsYWJsZUVkaXRvckxhbmd1YWdlcygpOiBzdHJpbmdbXSB7XHJcbiAgICBjb25zdCByZXN1bHQgPSBbREVGQVVMVF9FRElUT1JfTEFOR1VBR0VdO1xyXG4gICAgY29uc3QgbGFuZ3VhZ2VSb290ID0gam9pbihFZGl0b3IuUHJvamVjdC5wYXRoLCAnYXNzZXRzJywgJ2xhbmd1YWdlcycpO1xyXG4gICAgaWYgKGV4aXN0c1N5bmMobGFuZ3VhZ2VSb290KSkge1xyXG4gICAgICAgIGZvciAoY29uc3QgZW50cnkgb2YgcmVhZGRpclN5bmMobGFuZ3VhZ2VSb290KSkge1xyXG4gICAgICAgICAgICBjb25zdCBwYXRoID0gam9pbihsYW5ndWFnZVJvb3QsIGVudHJ5KTtcclxuICAgICAgICAgICAgaWYgKHN0YXRTeW5jKHBhdGgpLmlzRGlyZWN0b3J5KCkpIHtcclxuICAgICAgICAgICAgICAgIHJlc3VsdC5wdXNoKGVudHJ5KTtcclxuICAgICAgICAgICAgfVxyXG4gICAgICAgIH1cclxuICAgIH1cclxuXHJcbiAgICByZXR1cm4gdW5pcXVlKHJlc3VsdCkuc29ydCgpO1xyXG59XHJcblxyXG5mdW5jdGlvbiBub3JtYWxpemVMYW5ndWFnZXMobGFuZ3VhZ2VzOiB1bmtub3duW10pOiBzdHJpbmdbXSB7XHJcbiAgICBjb25zdCByZXN1bHQgPSBsYW5ndWFnZXNcclxuICAgICAgICAubWFwKChsYW5ndWFnZSkgPT4gdHlwZW9mIGxhbmd1YWdlID09PSAnc3RyaW5nJyA/IGxhbmd1YWdlLnRyaW0oKSA6ICcnKVxyXG4gICAgICAgIC5maWx0ZXIoQm9vbGVhbik7XHJcbiAgICByZXR1cm4gdW5pcXVlKHJlc3VsdC5sZW5ndGggPiAwID8gcmVzdWx0IDogW0RFRkFVTFRfRURJVE9SX0xBTkdVQUdFXSk7XHJcbn1cclxuXHJcbmZ1bmN0aW9uIHVuaXF1ZTxUPihpdGVtczogVFtdKTogVFtdIHtcclxuICAgIHJldHVybiBpdGVtcy5maWx0ZXIoKGl0ZW0sIGluZGV4KSA9PiBpdGVtcy5pbmRleE9mKGl0ZW0pID09PSBpbmRleCk7XHJcbn1cclxuXHJcbmZ1bmN0aW9uIGZvcm1hdFRleHQodGV4dDogc3RyaW5nLCBwYXJhbXM/OiBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPik6IHN0cmluZyB7XHJcbiAgICBpZiAoIXBhcmFtcykgcmV0dXJuIHRleHQ7XHJcblxyXG4gICAgbGV0IHJlc3VsdCA9IHRleHQ7XHJcbiAgICBmb3IgKGNvbnN0IGtleSBvZiBPYmplY3Qua2V5cyhwYXJhbXMpKSB7XHJcbiAgICAgICAgcmVzdWx0ID0gcmVzdWx0LnJlcGxhY2UobmV3IFJlZ0V4cChgXFxcXHske2tleX1cXFxcfWAsICdnJyksIFN0cmluZyhwYXJhbXNba2V5XSkpO1xyXG4gICAgfVxyXG4gICAgcmV0dXJuIHJlc3VsdDtcclxufVxyXG5cclxuZnVuY3Rpb24gcXVlcnlJMThuVGV4dChrZXk6IHN0cmluZywgcGFyYW1zPzogUmVjb3JkPHN0cmluZywgdW5rbm93bj4pOiBzdHJpbmcge1xyXG4gICAgY29uc3QgbGFuZ3VhZ2UgPSBjdXJyZW50TmV4dXNTZXR0aW5ncy5lZGl0b3JMYW5ndWFnZSB8fCBERUZBVUxUX0VESVRPUl9MQU5HVUFHRTtcclxuICAgIGNvbnN0IGJ1bmRsZU5hbWUgPSBjdXJyZW50TmV4dXNTZXR0aW5ncy5idW5kbGVOYW1lIHx8ICcnO1xyXG4gICAgbG9nSTE4blN0ZXAoJ3F1ZXJ5LXRleHQ6c3RhcnQnLCB7IGtleSwgYnVuZGxlTmFtZSwgbGFuZ3VhZ2UsIGhhc1BhcmFtczogISFwYXJhbXMgfSk7XHJcbiAgICBjb25zdCB0cmFuc2xhdGlvbnMgPSByZWFkSTE4bkZpbGUoYnVuZGxlTmFtZSwgbGFuZ3VhZ2UpO1xyXG4gICAgY29uc3QgcmVzdWx0ID0gZm9ybWF0VGV4dCh0cmFuc2xhdGlvbnNba2V5XSA/PyBrZXksIHBhcmFtcyk7XHJcbiAgICBsb2dJMThuU3RlcCgncXVlcnktdGV4dDpyZXN1bHQnLCB7IGtleSwgcmVzdWx0LCBtYXRjaGVkOiByZXN1bHQgIT09IGtleSB9KTtcclxuICAgIHJldHVybiByZXN1bHQ7XHJcbn1cclxuXHJcbmFzeW5jIGZ1bmN0aW9uIHBhcnNlSTE4blNwcml0ZUFzc2V0KHV1aWQ6IHN0cmluZyk6IFByb21pc2U8eyBidW5kbGVOYW1lOiBzdHJpbmc7IHJlbGF0aXZlUGF0aDogc3RyaW5nIH0gfCBudWxsPiB7XHJcbiAgICByZXR1cm4gcGFyc2VJMThuTG9jYWxpemVkQXNzZXQodXVpZCwgc3RyaXBTcHJpdGVQYXRoRGVjb3JhdGlvbnMpO1xyXG59XHJcblxyXG5hc3luYyBmdW5jdGlvbiBwYXJzZUkxOG5Mb2NhbGl6ZWRBc3NldChcclxuICAgIHV1aWQ6IHN0cmluZyxcclxuICAgIHN0cmlwUGF0aERlY29yYXRpb25zOiAocGF0aDogc3RyaW5nKSA9PiBzdHJpbmcgPSBzdHJpcEkxOG5Bc3NldFBhdGhEZWNvcmF0aW9ucyxcclxuKTogUHJvbWlzZTx7IGJ1bmRsZU5hbWU6IHN0cmluZzsgcmVsYXRpdmVQYXRoOiBzdHJpbmcgfSB8IG51bGw+IHtcclxuICAgIGNvbnN0IGluZm8gPSBhd2FpdCBxdWVyeUFzc2V0SW5mbyh1dWlkKTtcclxuICAgIGNvbnN0IGluZm9VcmwgPSBpbmZvPy51cmw7XHJcbiAgICBjb25zdCBpbmZvU291cmNlID0gaW5mbz8uc291cmNlO1xyXG4gICAgY29uc3QgdXJsID0gbm9ybWFsaXplQXNzZXRVcmwoXHJcbiAgICAgICAgdHlwZW9mIGluZm9VcmwgPT09ICdzdHJpbmcnID8gaW5mb1VybCA6IHR5cGVvZiBpbmZvU291cmNlID09PSAnc3RyaW5nJyA/IGluZm9Tb3VyY2UgOiAnJyxcclxuICAgICk7XHJcbiAgICBpZiAoIXVybCkgcmV0dXJuIG51bGw7XHJcblxyXG4gICAgY29uc3QgcGFyc2VkID0gcGFyc2VJMThuQXNzZXRVcmwodXJsKTtcclxuICAgIGlmICghcGFyc2VkKSByZXR1cm4gbnVsbDtcclxuXHJcbiAgICByZXR1cm4ge1xyXG4gICAgICAgIGJ1bmRsZU5hbWU6IHBhcnNlZC5idW5kbGVOYW1lLFxyXG4gICAgICAgIHJlbGF0aXZlUGF0aDogc3RyaXBQYXRoRGVjb3JhdGlvbnMocGFyc2VkLnJlbGF0aXZlUGF0aCksXHJcbiAgICB9O1xyXG59XHJcblxyXG5hc3luYyBmdW5jdGlvbiBxdWVyeUkxOG5TcHJpdGVBc3NldChidW5kbGVOYW1lOiBzdHJpbmcsIHJlbGF0aXZlUGF0aDogc3RyaW5nKTogUHJvbWlzZTx7IHV1aWQ6IHN0cmluZzsgdXJsOiBzdHJpbmcgfSB8IG51bGw+IHtcclxuICAgIGNvbnN0IGNsZWFuQnVuZGxlTmFtZSA9IFN0cmluZyhidW5kbGVOYW1lIHx8ICcnKS50cmltKCk7XHJcbiAgICBjb25zdCBjbGVhblJlbGF0aXZlUGF0aCA9IHN0cmlwU3ByaXRlUGF0aERlY29yYXRpb25zKFN0cmluZyhyZWxhdGl2ZVBhdGggfHwgJycpLnRyaW0oKSk7XHJcbiAgICBpZiAoIWNsZWFuQnVuZGxlTmFtZSB8fCAhY2xlYW5SZWxhdGl2ZVBhdGgpIHJldHVybiBudWxsO1xyXG5cclxuICAgIGNvbnN0IGxhbmd1YWdlcyA9IGxhbmd1YWdlUGF0aE5hbWVzKGN1cnJlbnROZXh1c1NldHRpbmdzLmVkaXRvckxhbmd1YWdlIHx8IERFRkFVTFRfRURJVE9SX0xBTkdVQUdFKTtcclxuICAgIGZvciAoY29uc3QgbGFuZ3VhZ2Ugb2YgbGFuZ3VhZ2VzKSB7XHJcbiAgICAgICAgY29uc3QgcmVzdWx0ID0gYXdhaXQgcXVlcnlJMThuU3ByaXRlQXNzZXRCeUxhbmd1YWdlKGxhbmd1YWdlLCBjbGVhbkJ1bmRsZU5hbWUsIGNsZWFuUmVsYXRpdmVQYXRoKTtcclxuICAgICAgICBpZiAocmVzdWx0KSByZXR1cm4gcmVzdWx0O1xyXG4gICAgfVxyXG5cclxuICAgIHJldHVybiBudWxsO1xyXG59XHJcblxyXG5hc3luYyBmdW5jdGlvbiBxdWVyeUkxOG5TcGluZUFzc2V0KGJ1bmRsZU5hbWU6IHN0cmluZywgcmVsYXRpdmVQYXRoOiBzdHJpbmcpOiBQcm9taXNlPHsgdXVpZDogc3RyaW5nOyB1cmw6IHN0cmluZyB9IHwgbnVsbD4ge1xyXG4gICAgcmV0dXJuIHF1ZXJ5STE4bkFzc2V0KGJ1bmRsZU5hbWUsIHJlbGF0aXZlUGF0aCwgSTE4Tl9TUElORV9FWFRFTlNJT05TLCBmaW5kQXNzZXRVdWlkKTtcclxufVxyXG5cclxuYXN5bmMgZnVuY3Rpb24gcXVlcnlJMThuRHJhZ29uQm9uZXNBc3NldChidW5kbGVOYW1lOiBzdHJpbmcsIHJlbGF0aXZlUGF0aDogc3RyaW5nKTogUHJvbWlzZTx7IHV1aWQ6IHN0cmluZzsgdXJsOiBzdHJpbmcgfSB8IG51bGw+IHtcclxuICAgIHJldHVybiBxdWVyeUkxOG5Bc3NldChidW5kbGVOYW1lLCByZWxhdGl2ZVBhdGgsIEkxOE5fRFJBR09OX0JPTkVTX0FTU0VUX0VYVEVOU0lPTlMsIGZpbmRBc3NldFV1aWQpO1xyXG59XHJcblxyXG5hc3luYyBmdW5jdGlvbiBxdWVyeUkxOG5EcmFnb25Cb25lc0F0bGFzQXNzZXQoYnVuZGxlTmFtZTogc3RyaW5nLCByZWxhdGl2ZVBhdGg6IHN0cmluZyk6IFByb21pc2U8eyB1dWlkOiBzdHJpbmc7IHVybDogc3RyaW5nIH0gfCBudWxsPiB7XHJcbiAgICByZXR1cm4gcXVlcnlJMThuQXNzZXQoYnVuZGxlTmFtZSwgcmVsYXRpdmVQYXRoLCBJMThOX0RSQUdPTl9CT05FU19BVExBU19FWFRFTlNJT05TLCBmaW5kQXNzZXRVdWlkKTtcclxufVxyXG5cclxuYXN5bmMgZnVuY3Rpb24gcXVlcnlJMThuQXNzZXQoXHJcbiAgICBidW5kbGVOYW1lOiBzdHJpbmcsXHJcbiAgICByZWxhdGl2ZVBhdGg6IHN0cmluZyxcclxuICAgIGV4dGVuc2lvbnM6IHN0cmluZ1tdLFxyXG4gICAgZmluZFV1aWQ6IChpbmZvOiBSZWNvcmQ8c3RyaW5nLCB1bmtub3duPiB8IG51bGwpID0+IHN0cmluZyxcclxuKTogUHJvbWlzZTx7IHV1aWQ6IHN0cmluZzsgdXJsOiBzdHJpbmcgfSB8IG51bGw+IHtcclxuICAgIGNvbnN0IGNsZWFuQnVuZGxlTmFtZSA9IFN0cmluZyhidW5kbGVOYW1lIHx8ICcnKS50cmltKCk7XHJcbiAgICBjb25zdCBjbGVhblJlbGF0aXZlUGF0aCA9IHN0cmlwSTE4bkFzc2V0UGF0aERlY29yYXRpb25zKFN0cmluZyhyZWxhdGl2ZVBhdGggfHwgJycpLnRyaW0oKSk7XHJcbiAgICBpZiAoIWNsZWFuQnVuZGxlTmFtZSB8fCAhY2xlYW5SZWxhdGl2ZVBhdGgpIHJldHVybiBudWxsO1xyXG5cclxuICAgIGNvbnN0IGxhbmd1YWdlcyA9IGxhbmd1YWdlUGF0aE5hbWVzKGN1cnJlbnROZXh1c1NldHRpbmdzLmVkaXRvckxhbmd1YWdlIHx8IERFRkFVTFRfRURJVE9SX0xBTkdVQUdFKTtcclxuICAgIGZvciAoY29uc3QgbGFuZ3VhZ2Ugb2YgbGFuZ3VhZ2VzKSB7XHJcbiAgICAgICAgZm9yIChjb25zdCBleHQgb2YgZXh0ZW5zaW9ucykge1xyXG4gICAgICAgICAgICBjb25zdCBhc3NldFVybCA9IGBkYjovL2Fzc2V0cy9sYW5ndWFnZXMvJHtsYW5ndWFnZX0vJHtjbGVhbkJ1bmRsZU5hbWV9LyR7Y2xlYW5SZWxhdGl2ZVBhdGh9JHtleHR9YDtcclxuICAgICAgICAgICAgY29uc3QgaW5mbyA9IGF3YWl0IHF1ZXJ5QXNzZXRJbmZvKGFzc2V0VXJsKTtcclxuICAgICAgICAgICAgY29uc3QgdXVpZCA9IGZpbmRVdWlkKGluZm8pO1xyXG4gICAgICAgICAgICBpZiAodXVpZCkge1xyXG4gICAgICAgICAgICAgICAgcmV0dXJuIHsgdXVpZCwgdXJsOiBhc3NldFVybCB9O1xyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG4gICAgfVxyXG5cclxuICAgIHJldHVybiBudWxsO1xyXG59XHJcblxyXG5hc3luYyBmdW5jdGlvbiBxdWVyeUkxOG5TcHJpdGVBc3NldEJ5TGFuZ3VhZ2UoXHJcbiAgICBsYW5ndWFnZTogc3RyaW5nLFxyXG4gICAgYnVuZGxlTmFtZTogc3RyaW5nLFxyXG4gICAgcmVsYXRpdmVQYXRoOiBzdHJpbmcsXHJcbik6IFByb21pc2U8eyB1dWlkOiBzdHJpbmc7IHVybDogc3RyaW5nIH0gfCBudWxsPiB7XHJcbiAgICBmb3IgKGNvbnN0IGV4dCBvZiBJMThOX1NQUklURV9FWFRFTlNJT05TKSB7XHJcbiAgICAgICAgY29uc3QgYXNzZXRVcmwgPSBgZGI6Ly9hc3NldHMvbGFuZ3VhZ2VzLyR7bGFuZ3VhZ2V9LyR7YnVuZGxlTmFtZX0vJHtyZWxhdGl2ZVBhdGh9JHtleHR9YDtcclxuICAgICAgICBjb25zdCBpbmZvID0gYXdhaXQgcXVlcnlBc3NldEluZm8oYXNzZXRVcmwpO1xyXG4gICAgICAgIGNvbnN0IHV1aWQgPSBmaW5kU3ByaXRlRnJhbWVVdWlkKGluZm8pO1xyXG4gICAgICAgIGlmICh1dWlkKSB7XHJcbiAgICAgICAgICAgIHJldHVybiB7IHV1aWQsIHVybDogYXNzZXRVcmwgfTtcclxuICAgICAgICB9XHJcbiAgICB9XHJcblxyXG4gICAgcmV0dXJuIG51bGw7XHJcbn1cclxuXHJcbmFzeW5jIGZ1bmN0aW9uIHF1ZXJ5QXNzZXRJbmZvKHVybE9yVXVpZE9yUGF0aDogc3RyaW5nKTogUHJvbWlzZTxSZWNvcmQ8c3RyaW5nLCB1bmtub3duPiB8IG51bGw+IHtcclxuICAgIHRyeSB7XHJcbiAgICAgICAgcmV0dXJuIGF3YWl0IEVkaXRvci5NZXNzYWdlLnJlcXVlc3QoJ2Fzc2V0LWRiJywgJ3F1ZXJ5LWFzc2V0LWluZm8nLCB1cmxPclV1aWRPclBhdGgpIGFzIFJlY29yZDxzdHJpbmcsIHVua25vd24+IHwgbnVsbDtcclxuICAgIH0gY2F0Y2ggKGVycm9yKSB7XHJcbiAgICAgICAgbG9nU3RlcCgncXVlcnlBc3NldEluZm86ZXJyb3InLCB7IHVybE9yVXVpZE9yUGF0aCwgZXJyb3IgfSk7XHJcbiAgICAgICAgcmV0dXJuIG51bGw7XHJcbiAgICB9XHJcbn1cclxuXHJcbmZ1bmN0aW9uIGZpbmRTcHJpdGVGcmFtZVV1aWQoaW5mbzogUmVjb3JkPHN0cmluZywgdW5rbm93bj4gfCBudWxsKTogc3RyaW5nIHtcclxuICAgIGlmICghaW5mbykgcmV0dXJuICcnO1xyXG5cclxuICAgIGlmIChpbmZvLnR5cGUgPT09ICdjYy5TcHJpdGVGcmFtZScgfHwgaW5mby5pbXBvcnRlciA9PT0gJ3Nwcml0ZS1mcmFtZScgfHwgaW5mby5uYW1lID09PSAnc3ByaXRlRnJhbWUnKSB7XHJcbiAgICAgICAgcmV0dXJuIHR5cGVvZiBpbmZvLnV1aWQgPT09ICdzdHJpbmcnID8gaW5mby51dWlkIDogJyc7XHJcbiAgICB9XHJcblxyXG4gICAgY29uc3Qgc3ViQXNzZXRzID0gaW5mby5zdWJBc3NldHM7XHJcbiAgICBpZiAoIXN1YkFzc2V0cyB8fCB0eXBlb2Ygc3ViQXNzZXRzICE9PSAnb2JqZWN0JykgcmV0dXJuICcnO1xyXG5cclxuICAgIGZvciAoY29uc3Qgc3ViQXNzZXQgb2YgT2JqZWN0LnZhbHVlcyhzdWJBc3NldHMgYXMgUmVjb3JkPHN0cmluZywgdW5rbm93bj4pKSB7XHJcbiAgICAgICAgaWYgKCFzdWJBc3NldCB8fCB0eXBlb2Ygc3ViQXNzZXQgIT09ICdvYmplY3QnKSBjb250aW51ZTtcclxuXHJcbiAgICAgICAgY29uc3QgcmVjb3JkID0gc3ViQXNzZXQgYXMgUmVjb3JkPHN0cmluZywgdW5rbm93bj47XHJcbiAgICAgICAgaWYgKHJlY29yZC5pbXBvcnRlciA9PT0gJ3Nwcml0ZS1mcmFtZScgfHwgcmVjb3JkLm5hbWUgPT09ICdzcHJpdGVGcmFtZScgfHwgcmVjb3JkLnR5cGUgPT09ICdjYy5TcHJpdGVGcmFtZScpIHtcclxuICAgICAgICAgICAgcmV0dXJuIHR5cGVvZiByZWNvcmQudXVpZCA9PT0gJ3N0cmluZycgPyByZWNvcmQudXVpZCA6ICcnO1xyXG4gICAgICAgIH1cclxuICAgIH1cclxuXHJcbiAgICByZXR1cm4gJyc7XHJcbn1cclxuXHJcbmZ1bmN0aW9uIGZpbmRBc3NldFV1aWQoaW5mbzogUmVjb3JkPHN0cmluZywgdW5rbm93bj4gfCBudWxsKTogc3RyaW5nIHtcclxuICAgIHJldHVybiB0eXBlb2YgaW5mbz8udXVpZCA9PT0gJ3N0cmluZycgPyBpbmZvLnV1aWQgOiAnJztcclxufVxyXG5cclxuZnVuY3Rpb24gbm9ybWFsaXplQXNzZXRVcmwodXJsOiBzdHJpbmcpOiBzdHJpbmcge1xyXG4gICAgcmV0dXJuIHVybC5yZXBsYWNlKC9cXC9zcHJpdGVGcmFtZSQvLCAnJyk7XHJcbn1cclxuXHJcbmZ1bmN0aW9uIHBhcnNlSTE4bkFzc2V0VXJsKHVybDogc3RyaW5nKTogeyBsYW5ndWFnZTogc3RyaW5nOyBidW5kbGVOYW1lOiBzdHJpbmc7IHJlbGF0aXZlUGF0aDogc3RyaW5nIH0gfCBudWxsIHtcclxuICAgIGNvbnN0IG1hdGNoID0gbm9ybWFsaXplQXNzZXRVcmwodXJsKS5tYXRjaCgvXmRiOlxcL1xcL2Fzc2V0c1xcL2xhbmd1YWdlc1xcLyhbXi9dKylcXC8oW14vXSspXFwvKC4rKSQvKTtcclxuICAgIGlmICghbWF0Y2gpIHJldHVybiBudWxsO1xyXG5cclxuICAgIHJldHVybiB7XHJcbiAgICAgICAgbGFuZ3VhZ2U6IG1hdGNoWzFdLFxyXG4gICAgICAgIGJ1bmRsZU5hbWU6IG1hdGNoWzJdLFxyXG4gICAgICAgIHJlbGF0aXZlUGF0aDogc3RyaXBTcHJpdGVQYXRoRGVjb3JhdGlvbnMobWF0Y2hbM10pLFxyXG4gICAgfTtcclxufVxyXG5cclxuZnVuY3Rpb24gc3RyaXBTcHJpdGVQYXRoRGVjb3JhdGlvbnMocGF0aDogc3RyaW5nKTogc3RyaW5nIHtcclxuICAgIHJldHVybiBwYXRoXHJcbiAgICAgICAgLnJlcGxhY2UoL1xcL3Nwcml0ZUZyYW1lJC8sICcnKVxyXG4gICAgICAgIC5yZXBsYWNlKC9cXC4ocG5nfGpwZ3xqcGVnfHdlYnApJC9pLCAnJyk7XHJcbn1cclxuXHJcbmZ1bmN0aW9uIHN0cmlwSTE4bkFzc2V0UGF0aERlY29yYXRpb25zKHBhdGg6IHN0cmluZyk6IHN0cmluZyB7XHJcbiAgICByZXR1cm4gcGF0aFxyXG4gICAgICAgIC5yZXBsYWNlKC9cXC9zcHJpdGVGcmFtZSQvLCAnJylcclxuICAgICAgICAucmVwbGFjZSgvXFwuKHBuZ3xqcGd8anBlZ3x3ZWJwfHNrZWx8anNvbnxhdGxhcykkL2ksICcnKTtcclxufVxyXG5cclxuZnVuY3Rpb24gd2Fsa0ZpbGVzKHJvb3Q6IHN0cmluZywgbWF0Y2hlcjogKGZpbGU6IHN0cmluZykgPT4gYm9vbGVhbik6IHN0cmluZ1tdIHtcclxuICAgIGlmICghZXhpc3RzU3luYyhyb290KSkge1xyXG4gICAgICAgIGxvZ1N0ZXAoJ3dhbGtGaWxlczptaXNzaW5nLXJvb3QnLCB7IHJvb3QgfSk7XHJcbiAgICAgICAgcmV0dXJuIFtdO1xyXG4gICAgfVxyXG5cclxuICAgIGNvbnN0IHJlc3VsdDogc3RyaW5nW10gPSBbXTtcclxuICAgIGZvciAoY29uc3QgZW50cnkgb2YgcmVhZGRpclN5bmMocm9vdCkpIHtcclxuICAgICAgICBjb25zdCBmaWxlID0gam9pbihyb290LCBlbnRyeSk7XHJcbiAgICAgICAgY29uc3Qgc3RhdCA9IHN0YXRTeW5jKGZpbGUpO1xyXG4gICAgICAgIGlmIChzdGF0LmlzRGlyZWN0b3J5KCkpIHtcclxuICAgICAgICAgICAgcmVzdWx0LnB1c2goLi4ud2Fsa0ZpbGVzKGZpbGUsIG1hdGNoZXIpKTtcclxuICAgICAgICB9IGVsc2UgaWYgKG1hdGNoZXIoZmlsZSkpIHtcclxuICAgICAgICAgICAgcmVzdWx0LnB1c2goZmlsZSk7XHJcbiAgICAgICAgfVxyXG4gICAgfVxyXG5cclxuICAgIHJldHVybiByZXN1bHQ7XHJcbn1cclxuXHJcbmZ1bmN0aW9uIHJlYWRDdXJyZW50U2NlbmVVdWlkKCk6IHN0cmluZyB8IHVuZGVmaW5lZCB7XHJcbiAgICBpZiAoY3VycmVudFNjZW5lVXVpZCkge1xyXG4gICAgICAgIGxvZ1N0ZXAoJ3JlYWRDdXJyZW50U2NlbmVVdWlkOmZyb20tYnJvYWRjYXN0JywgeyB1dWlkOiBjdXJyZW50U2NlbmVVdWlkIH0pO1xyXG4gICAgICAgIHJldHVybiBjdXJyZW50U2NlbmVVdWlkO1xyXG4gICAgfVxyXG5cclxuICAgIGNvbnN0IHNldHRpbmdzUGF0aCA9IGpvaW4oRWRpdG9yLlByb2plY3QucGF0aCwgU0NFTkVfU0VUVElOR1NfUEFUSCk7XHJcbiAgICBsb2dTdGVwKCdyZWFkQ3VycmVudFNjZW5lVXVpZDpmcm9tLXNldHRpbmdzOnN0YXJ0JywgeyBzZXR0aW5nc1BhdGggfSk7XHJcblxyXG4gICAgY29uc3Qgc2V0dGluZ3MgPSByZWFkSnNvbkZpbGU8UmVjb3JkPHN0cmluZywgdW5rbm93bj4+KHNldHRpbmdzUGF0aCk7XHJcbiAgICBjb25zdCB1dWlkID0gc2V0dGluZ3M/LlsnY3VycmVudC1zY2VuZSddO1xyXG4gICAgY29uc3QgcmVzdWx0ID0gdHlwZW9mIHV1aWQgPT09ICdzdHJpbmcnICYmIHV1aWQubGVuZ3RoID4gMCA/IHV1aWQgOiB1bmRlZmluZWQ7XHJcbiAgICBsb2dTdGVwKCdyZWFkQ3VycmVudFNjZW5lVXVpZDpmcm9tLXNldHRpbmdzOnJlc3VsdCcsIHsgdXVpZDogcmVzdWx0IH0pO1xyXG4gICAgcmV0dXJuIHJlc3VsdDtcclxufVxyXG5cclxuZnVuY3Rpb24gZmluZFNjZW5lUGF0aEJ5VXVpZCh1dWlkOiBzdHJpbmcpOiBzdHJpbmcgfCB1bmRlZmluZWQge1xyXG4gICAgY29uc3QgYXNzZXRzUm9vdCA9IGpvaW4oRWRpdG9yLlByb2plY3QucGF0aCwgJ2Fzc2V0cycpO1xyXG4gICAgbG9nU3RlcCgnZmluZFNjZW5lUGF0aEJ5VXVpZDpzdGFydCcsIHsgdXVpZCwgYXNzZXRzUm9vdCB9KTtcclxuXHJcbiAgICBjb25zdCBzY2VuZU1ldGFzID0gd2Fsa0ZpbGVzKGFzc2V0c1Jvb3QsIChmaWxlKSA9PiBmaWxlLmVuZHNXaXRoKCcuc2NlbmUubWV0YScpKTtcclxuICAgIGxvZ1N0ZXAoJ2ZpbmRTY2VuZVBhdGhCeVV1aWQ6bWV0YXMtZm91bmQnLCB7IGNvdW50OiBzY2VuZU1ldGFzLmxlbmd0aCB9KTtcclxuXHJcbiAgICBmb3IgKGNvbnN0IG1ldGFQYXRoIG9mIHNjZW5lTWV0YXMpIHtcclxuICAgICAgICBjb25zdCBtZXRhID0gcmVhZEpzb25GaWxlPFJlY29yZDxzdHJpbmcsIHVua25vd24+PihtZXRhUGF0aCk7XHJcbiAgICAgICAgaWYgKG1ldGE/LnV1aWQgPT09IHV1aWQpIHtcclxuICAgICAgICAgICAgY29uc3Qgc2NlbmVQYXRoID0gbWV0YVBhdGgucmVwbGFjZSgvXFwubWV0YSQvLCAnJyk7XHJcbiAgICAgICAgICAgIGxvZ1N0ZXAoJ2ZpbmRTY2VuZVBhdGhCeVV1aWQ6bWF0Y2hlZC1tZXRhJywgeyBtZXRhUGF0aCwgc2NlbmVQYXRoLCBleGlzdHM6IGV4aXN0c1N5bmMoc2NlbmVQYXRoKSB9KTtcclxuICAgICAgICAgICAgcmV0dXJuIGV4aXN0c1N5bmMoc2NlbmVQYXRoKSA/IHNjZW5lUGF0aCA6IHVuZGVmaW5lZDtcclxuICAgICAgICB9XHJcbiAgICB9XHJcblxyXG4gICAgbG9nU3RlcCgnZmluZFNjZW5lUGF0aEJ5VXVpZDpub3QtZm91bmQnLCB7IHV1aWQgfSk7XHJcbiAgICByZXR1cm4gdW5kZWZpbmVkO1xyXG59XHJcblxyXG5mdW5jdGlvbiBmaW5kU2NlbmVQYXRoQnlSb290TmFtZShyb290TmFtZTogc3RyaW5nKTogc3RyaW5nIHwgdW5kZWZpbmVkIHtcclxuICAgIGNvbnN0IGFzc2V0c1Jvb3QgPSBqb2luKEVkaXRvci5Qcm9qZWN0LnBhdGgsICdhc3NldHMnKTtcclxuICAgIGxvZ1N0ZXAoJ2ZpbmRTY2VuZVBhdGhCeVJvb3ROYW1lOnN0YXJ0JywgeyByb290TmFtZSwgYXNzZXRzUm9vdCB9KTtcclxuXHJcbiAgICBjb25zdCBzY2VuZU1ldGFzID0gd2Fsa0ZpbGVzKGFzc2V0c1Jvb3QsIChmaWxlKSA9PiBmaWxlLmVuZHNXaXRoKCcuc2NlbmUubWV0YScpKTtcclxuICAgIGxvZ1N0ZXAoJ2ZpbmRTY2VuZVBhdGhCeVJvb3ROYW1lOm1ldGFzLWZvdW5kJywgeyBjb3VudDogc2NlbmVNZXRhcy5sZW5ndGggfSk7XHJcblxyXG4gICAgZm9yIChjb25zdCBtZXRhUGF0aCBvZiBzY2VuZU1ldGFzKSB7XHJcbiAgICAgICAgY29uc3Qgc2NlbmVQYXRoID0gbWV0YVBhdGgucmVwbGFjZSgvXFwubWV0YSQvLCAnJyk7XHJcbiAgICAgICAgY29uc3Qgc2NlbmVOYW1lID0gYmFzZW5hbWUoc2NlbmVQYXRoLCAnLnNjZW5lJyk7XHJcbiAgICAgICAgaWYgKHNjZW5lTmFtZSA9PT0gcm9vdE5hbWUpIHtcclxuICAgICAgICAgICAgbG9nU3RlcCgnZmluZFNjZW5lUGF0aEJ5Um9vdE5hbWU6bWF0Y2hlZC1maWxlLW5hbWUnLCB7IHNjZW5lTmFtZSwgbWV0YVBhdGgsIHNjZW5lUGF0aCwgZXhpc3RzOiBleGlzdHNTeW5jKHNjZW5lUGF0aCkgfSk7XHJcbiAgICAgICAgICAgIHJldHVybiBleGlzdHNTeW5jKHNjZW5lUGF0aCkgPyBzY2VuZVBhdGggOiB1bmRlZmluZWQ7XHJcbiAgICAgICAgfVxyXG4gICAgfVxyXG5cclxuICAgIGxvZ1N0ZXAoJ2ZpbmRTY2VuZVBhdGhCeVJvb3ROYW1lOm5vdC1mb3VuZCcsIHsgcm9vdE5hbWUgfSk7XHJcbiAgICByZXR1cm4gdW5kZWZpbmVkO1xyXG59XHJcblxyXG5mdW5jdGlvbiBmaW5kU2V0dGluZ3NJblNlcmlhbGl6ZWRTY2VuZShzY2VuZURhdGE6IHVua25vd24sIHBhdGggPSAnJCcpOiBOZXh1c1NldHRpbmdzRGF0YSB8IHVuZGVmaW5lZCB7XHJcbiAgICBpZiAoQXJyYXkuaXNBcnJheShzY2VuZURhdGEpKSB7XHJcbiAgICAgICAgZm9yIChsZXQgaSA9IDA7IGkgPCBzY2VuZURhdGEubGVuZ3RoOyBpKyspIHtcclxuICAgICAgICAgICAgY29uc3QgcmVzdWx0ID0gZmluZFNldHRpbmdzSW5TZXJpYWxpemVkU2NlbmUoc2NlbmVEYXRhW2ldLCBgJHtwYXRofVske2l9XWApO1xyXG4gICAgICAgICAgICBpZiAocmVzdWx0ICE9PSB1bmRlZmluZWQpIHJldHVybiByZXN1bHQ7XHJcbiAgICAgICAgfVxyXG4gICAgICAgIHJldHVybiB1bmRlZmluZWQ7XHJcbiAgICB9XHJcblxyXG4gICAgaWYgKCFzY2VuZURhdGEgfHwgdHlwZW9mIHNjZW5lRGF0YSAhPT0gJ29iamVjdCcpIHJldHVybiB1bmRlZmluZWQ7XHJcblxyXG4gICAgY29uc3QgcmVjb3JkID0gc2NlbmVEYXRhIGFzIFJlY29yZDxzdHJpbmcsIHVua25vd24+O1xyXG4gICAgaWYgKFxyXG4gICAgICAgIHR5cGVvZiByZWNvcmQub3JpZW50YXRpb24gPT09ICdudW1iZXInXHJcbiAgICAgICAgfHwgdHlwZW9mIHJlY29yZC5fb3JpZW50YXRpb24gPT09ICdudW1iZXInXHJcbiAgICApIHtcclxuICAgICAgICBjb25zdCBvcmllbnRhdGlvbiA9IHR5cGVvZiByZWNvcmQub3JpZW50YXRpb24gPT09ICdudW1iZXInID8gcmVjb3JkLm9yaWVudGF0aW9uIDogcmVjb3JkLl9vcmllbnRhdGlvbjtcclxuICAgICAgICBjb25zdCBidW5kbGVOYW1lID0gdHlwZW9mIHJlY29yZC5idW5kbGVOYW1lID09PSAnc3RyaW5nJyA/IHJlY29yZC5idW5kbGVOYW1lIDogcmVjb3JkLl9idW5kbGVOYW1lO1xyXG4gICAgICAgIGNvbnN0IHNldHRpbmdzID0ge1xyXG4gICAgICAgICAgICBidW5kbGVOYW1lOiB0eXBlb2YgYnVuZGxlTmFtZSA9PT0gJ3N0cmluZycgPyBidW5kbGVOYW1lIDogJycsXHJcbiAgICAgICAgICAgIGVkaXRvckxhbmd1YWdlOiBjdXJyZW50TmV4dXNTZXR0aW5ncy5lZGl0b3JMYW5ndWFnZSB8fCBERUZBVUxUX0VESVRPUl9MQU5HVUFHRSxcclxuICAgICAgICAgICAgb3JpZW50YXRpb246IHR5cGVvZiBvcmllbnRhdGlvbiA9PT0gJ251bWJlcicgPyBvcmllbnRhdGlvbiA6IDAsXHJcbiAgICAgICAgfTtcclxuICAgICAgICBsb2dTdGVwKCdmaW5kU2V0dGluZ3NJblNlcmlhbGl6ZWRTY2VuZTpoaXQnLCB7IHBhdGgsIHNldHRpbmdzLCB0eXBlOiByZWNvcmQuX190eXBlX18gfSk7XHJcbiAgICAgICAgcmV0dXJuIHNldHRpbmdzO1xyXG4gICAgfVxyXG5cclxuICAgIGZvciAoY29uc3QgW2tleSwgdmFsdWVdIG9mIE9iamVjdC5lbnRyaWVzKHJlY29yZCkpIHtcclxuICAgICAgICBjb25zdCByZXN1bHQgPSBmaW5kU2V0dGluZ3NJblNlcmlhbGl6ZWRTY2VuZSh2YWx1ZSwgYCR7cGF0aH0uJHtrZXl9YCk7XHJcbiAgICAgICAgaWYgKHJlc3VsdCAhPT0gdW5kZWZpbmVkKSByZXR1cm4gcmVzdWx0O1xyXG4gICAgfVxyXG5cclxuICAgIHJldHVybiB1bmRlZmluZWQ7XHJcbn1cclxuXHJcbmZ1bmN0aW9uIHNldHRpbmdzRnJvbUN1cnJlbnRTY2VuZUFzc2V0KCk6IE5leHVzU2V0dGluZ3NEYXRhIHwgdW5kZWZpbmVkIHtcclxuICAgIGxvZ1N0ZXAoJ3NldHRpbmdzRnJvbUN1cnJlbnRTY2VuZUFzc2V0OnN0YXJ0Jyk7XHJcblxyXG4gICAgY29uc3QgdXVpZCA9IHJlYWRDdXJyZW50U2NlbmVVdWlkKCk7XHJcbiAgICBpZiAoIXV1aWQpIHtcclxuICAgICAgICBsb2dTdGVwKCdzZXR0aW5nc0Zyb21DdXJyZW50U2NlbmVBc3NldDpuby1jdXJyZW50LXV1aWQnKTtcclxuICAgICAgICByZXR1cm4gdW5kZWZpbmVkO1xyXG4gICAgfVxyXG5cclxuICAgIGNvbnN0IHNjZW5lUGF0aCA9IGZpbmRTY2VuZVBhdGhCeVV1aWQodXVpZCk7XHJcbiAgICBpZiAoIXNjZW5lUGF0aCkge1xyXG4gICAgICAgIGNvbnNvbGUud2FybihgWyR7UEFDS0FHRV9OQU1FfV0gQ291bGQgbm90IGZpbmQgc2NlbmUgZmlsZSBmb3IgdXVpZDogJHt1dWlkfWApO1xyXG4gICAgICAgIHJldHVybiB1bmRlZmluZWQ7XHJcbiAgICB9XHJcblxyXG4gICAgY29uc3Qgc2NlbmVEYXRhID0gcmVhZEpzb25GaWxlKHNjZW5lUGF0aCk7XHJcbiAgICBpZiAoIXNjZW5lRGF0YSkge1xyXG4gICAgICAgIGxvZ1N0ZXAoJ3NldHRpbmdzRnJvbUN1cnJlbnRTY2VuZUFzc2V0Om5vLXNjZW5lLWRhdGEnLCB7IHNjZW5lUGF0aCB9KTtcclxuICAgICAgICByZXR1cm4gdW5kZWZpbmVkO1xyXG4gICAgfVxyXG5cclxuICAgIGNvbnN0IHNldHRpbmdzID0gZmluZFNldHRpbmdzSW5TZXJpYWxpemVkU2NlbmUoc2NlbmVEYXRhKTtcclxuICAgIGlmICghc2V0dGluZ3MpIHtcclxuICAgICAgICBsb2dTdGVwKCdzZXR0aW5nc0Zyb21DdXJyZW50U2NlbmVBc3NldDpuby1jb21wb25lbnQnLCB7IHNjZW5lUGF0aCB9KTtcclxuICAgICAgICByZXR1cm4gdW5kZWZpbmVkO1xyXG4gICAgfVxyXG5cclxuICAgIGxvZ1N0ZXAoJ3NldHRpbmdzRnJvbUN1cnJlbnRTY2VuZUFzc2V0OnJlc29sdmVkJywgeyB1dWlkLCBzY2VuZVBhdGgsIHNldHRpbmdzIH0pO1xyXG4gICAgcmV0dXJuIHNldHRpbmdzO1xyXG59XHJcblxyXG5mdW5jdGlvbiBzZXR0aW5nc0Zyb21TY2VuZVBhdGgoc2NlbmVQYXRoOiBzdHJpbmcsIHJlYXNvbjogc3RyaW5nKTogTmV4dXNTZXR0aW5nc0RhdGEgfCB1bmRlZmluZWQge1xyXG4gICAgY29uc3Qgc2NlbmVEYXRhID0gcmVhZEpzb25GaWxlKHNjZW5lUGF0aCk7XHJcbiAgICBpZiAoIXNjZW5lRGF0YSkge1xyXG4gICAgICAgIGxvZ1N0ZXAoJ3NldHRpbmdzRnJvbVNjZW5lUGF0aDpuby1zY2VuZS1kYXRhJywgeyBzY2VuZVBhdGgsIHJlYXNvbiB9KTtcclxuICAgICAgICByZXR1cm4gdW5kZWZpbmVkO1xyXG4gICAgfVxyXG5cclxuICAgIGNvbnN0IHNldHRpbmdzID0gZmluZFNldHRpbmdzSW5TZXJpYWxpemVkU2NlbmUoc2NlbmVEYXRhKTtcclxuICAgIGlmICghc2V0dGluZ3MpIHtcclxuICAgICAgICBsb2dTdGVwKCdzZXR0aW5nc0Zyb21TY2VuZVBhdGg6bm8tY29tcG9uZW50JywgeyBzY2VuZVBhdGgsIHJlYXNvbiB9KTtcclxuICAgICAgICByZXR1cm4gdW5kZWZpbmVkO1xyXG4gICAgfVxyXG5cclxuICAgIGxvZ1N0ZXAoJ3NldHRpbmdzRnJvbVNjZW5lUGF0aDpyZXNvbHZlZCcsIHsgcmVhc29uLCBzY2VuZVBhdGgsIHNldHRpbmdzIH0pO1xyXG4gICAgcmV0dXJuIHNldHRpbmdzO1xyXG59XHJcblxyXG5hc3luYyBmdW5jdGlvbiBzeW5jRnJvbUN1cnJlbnRTY2VuZShvcHRpb25zOiBBcHBseURlc2lnblJlc29sdXRpb25PcHRpb25zID0ge30pOiBQcm9taXNlPHZvaWQ+IHtcclxuICAgIGxvZ1N0ZXAoJ3N5bmNGcm9tQ3VycmVudFNjZW5lOnN0YXJ0JywgeyBjdXJyZW50U2NlbmVVdWlkIH0pO1xyXG5cclxuICAgIGNvbnN0IHJlYWR5ID0gYXdhaXQgd2FpdFNjZW5lUmVhZHkoKTtcclxuICAgIGlmICghcmVhZHkpIHtcclxuICAgICAgICBjb25zb2xlLndhcm4oYFske1BBQ0tBR0VfTkFNRX1dIFNjZW5lIGlzIG5vdCByZWFkeSwgc2tpcCByZXNvbHV0aW9uIHN5bmMuYCk7XHJcbiAgICAgICAgcmV0dXJuO1xyXG4gICAgfVxyXG5cclxuICAgIGNvbnN0IHRyZWUgPSBhd2FpdCBFZGl0b3IuTWVzc2FnZS5yZXF1ZXN0KCdzY2VuZScsICdxdWVyeS1ub2RlLXRyZWUnKSBhcyB1bmtub3duIGFzIER1bXBOb2RlIHwgdW5kZWZpbmVkO1xyXG4gICAgY29uc3Qgcm9vdE5hbWUgPSByZWFkRHVtcFZhbHVlPHN0cmluZz4odHJlZT8ubmFtZSk7XHJcbiAgICBsb2dTdGVwKCdzeW5jRnJvbUN1cnJlbnRTY2VuZTpxdWVyeS1ub2RlLXRyZWUtcmVzdWx0Jywge1xyXG4gICAgICAgIGhhc1RyZWU6ICEhdHJlZSxcclxuICAgICAgICByb290TmFtZSxcclxuICAgICAgICBjaGlsZENvdW50OiB0cmVlPy5jaGlsZHJlbj8ubGVuZ3RoID8/IDAsXHJcbiAgICAgICAgY29tcENvdW50OiB0cmVlPy5fX2NvbXBzX18/Lmxlbmd0aCA/PyAwLFxyXG4gICAgfSk7XHJcblxyXG4gICAgY29uc3QgY29tcCA9IGZpbmROZXh1c1NldHRpbmdzKHRyZWUpO1xyXG4gICAgaWYgKGNvbXApIHtcclxuICAgICAgICBjb25zdCBzZXR0aW5ncyA9IHNldHRpbmdzRnJvbUNvbXBvbmVudChjb21wKTtcclxuICAgICAgICBpZiAoc2V0dGluZ3MpIHtcclxuICAgICAgICAgICAgYXdhaXQgYXBwbHlOZXh1c1NldHRpbmdzKHNldHRpbmdzLCBgU3luY2VkIGZyb20gbGl2ZSAke0NPTVBPTkVOVF9OQU1FfWAsIG9wdGlvbnMpO1xyXG4gICAgICAgICAgICByZXR1cm47XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBjb25zb2xlLndhcm4oYFske1BBQ0tBR0VfTkFNRX1dIEludmFsaWQgbGl2ZSAke0NPTVBPTkVOVF9OQU1FfSBjb21wb25lbnQgZGF0YS5gKTtcclxuICAgIH0gZWxzZSB7XHJcbiAgICAgICAgbG9nU3RlcCgnc3luY0Zyb21DdXJyZW50U2NlbmU6bm8tbGl2ZS1jb21wb25lbnQnKTtcclxuICAgIH1cclxuXHJcbiAgICBpZiAocm9vdE5hbWUpIHtcclxuICAgICAgICBjb25zdCBzY2VuZVBhdGggPSBmaW5kU2NlbmVQYXRoQnlSb290TmFtZShyb290TmFtZSk7XHJcbiAgICAgICAgaWYgKHNjZW5lUGF0aCkge1xyXG4gICAgICAgICAgICBjb25zdCBzZXR0aW5nc0Zyb21Sb290TmFtZSA9IHNldHRpbmdzRnJvbVNjZW5lUGF0aChzY2VuZVBhdGgsIGByb290TmFtZT0ke3Jvb3ROYW1lfWApO1xyXG4gICAgICAgICAgICBpZiAoc2V0dGluZ3NGcm9tUm9vdE5hbWUpIHtcclxuICAgICAgICAgICAgICAgIGF3YWl0IGFwcGx5TmV4dXNTZXR0aW5ncyhzZXR0aW5nc0Zyb21Sb290TmFtZSwgYFN5bmNlZCBmcm9tICR7Q09NUE9ORU5UX05BTUV9IHNjZW5lIGFzc2V0IGJ5IHJvb3QgbmFtZWAsIG9wdGlvbnMpO1xyXG4gICAgICAgICAgICAgICAgcmV0dXJuO1xyXG4gICAgICAgICAgICB9XHJcbiAgICAgICAgfVxyXG4gICAgfVxyXG5cclxuICAgIGNvbnN0IHNldHRpbmdzRnJvbUFzc2V0ID0gc2V0dGluZ3NGcm9tQ3VycmVudFNjZW5lQXNzZXQoKTtcclxuICAgIGlmIChzZXR0aW5nc0Zyb21Bc3NldCkge1xyXG4gICAgICAgIGF3YWl0IGFwcGx5TmV4dXNTZXR0aW5ncyhzZXR0aW5nc0Zyb21Bc3NldCwgYFN5bmNlZCBmcm9tICR7Q09NUE9ORU5UX05BTUV9IHNjZW5lIGFzc2V0YCwgb3B0aW9ucyk7XHJcbiAgICAgICAgcmV0dXJuO1xyXG4gICAgfVxyXG5cclxuICAgIGxvZ1N0ZXAoJ3N5bmNGcm9tQ3VycmVudFNjZW5lOm5vLWNvbXBvbmVudCcpO1xyXG59XHJcblxyXG5mdW5jdGlvbiBzY2hlZHVsZVN5bmNGcm9tQ3VycmVudFNjZW5lKG9wdGlvbnM6IEFwcGx5RGVzaWduUmVzb2x1dGlvbk9wdGlvbnMgPSB7fSk6IHZvaWQge1xyXG4gICAgbG9nU3RlcCgnc2NoZWR1bGVTeW5jRnJvbUN1cnJlbnRTY2VuZScsIHsgaGFkUGVuZGluZ1RpbWVyOiAhIXN5bmNUaW1lciwgY3VycmVudFNjZW5lVXVpZCB9KTtcclxuXHJcbiAgICBpZiAoc3luY1RpbWVyKSBjbGVhclRpbWVvdXQoc3luY1RpbWVyKTtcclxuICAgIHN5bmNUaW1lciA9IHNldFRpbWVvdXQoKCkgPT4ge1xyXG4gICAgICAgIHN5bmNUaW1lciA9IHVuZGVmaW5lZDtcclxuICAgICAgICB2b2lkIHN5bmNGcm9tQ3VycmVudFNjZW5lKG9wdGlvbnMpLmNhdGNoKChlcnJvcikgPT4ge1xyXG4gICAgICAgICAgICBjb25zb2xlLmVycm9yKGBbJHtQQUNLQUdFX05BTUV9XSBTeW5jIGZhaWxlZDpgLCBlcnJvcik7XHJcbiAgICAgICAgfSk7XHJcbiAgICB9LCAzMDApO1xyXG59XHJcblxyXG5mdW5jdGlvbiBhZGRCcm9hZGNhc3RMaXN0ZW5lcihtZXNzYWdlOiBzdHJpbmcsIGhhbmRsZXI6ICguLi5hcmdzOiB1bmtub3duW10pID0+IHZvaWQpOiB2b2lkIHtcclxuICAgIGNvbnN0IHByb3RlY3RlZE1lc3NhZ2UgPSAoRWRpdG9yLk1lc3NhZ2UgYXMgdW5rbm93biBhcyB7XHJcbiAgICAgICAgX19wcm90ZWN0ZWRfXz86IHtcclxuICAgICAgICAgICAgYWRkQnJvYWRjYXN0TGlzdGVuZXI/OiAobWVzc2FnZTogc3RyaW5nLCBmdW5jOiBGdW5jdGlvbikgPT4gdm9pZDtcclxuICAgICAgICB9O1xyXG4gICAgfSkuX19wcm90ZWN0ZWRfXztcclxuXHJcbiAgICBwcm90ZWN0ZWRNZXNzYWdlPy5hZGRCcm9hZGNhc3RMaXN0ZW5lcj8uKG1lc3NhZ2UsIGhhbmRsZXIpO1xyXG59XHJcblxyXG5mdW5jdGlvbiByZW1vdmVCcm9hZGNhc3RMaXN0ZW5lcihtZXNzYWdlOiBzdHJpbmcsIGhhbmRsZXI6ICguLi5hcmdzOiB1bmtub3duW10pID0+IHZvaWQpOiB2b2lkIHtcclxuICAgIGNvbnN0IHByb3RlY3RlZE1lc3NhZ2UgPSAoRWRpdG9yLk1lc3NhZ2UgYXMgdW5rbm93biBhcyB7XHJcbiAgICAgICAgX19wcm90ZWN0ZWRfXz86IHtcclxuICAgICAgICAgICAgcmVtb3ZlQnJvYWRjYXN0TGlzdGVuZXI/OiAobWVzc2FnZTogc3RyaW5nLCBmdW5jOiBGdW5jdGlvbikgPT4gdm9pZDtcclxuICAgICAgICB9O1xyXG4gICAgfSkuX19wcm90ZWN0ZWRfXztcclxuXHJcbiAgICBwcm90ZWN0ZWRNZXNzYWdlPy5yZW1vdmVCcm9hZGNhc3RMaXN0ZW5lcj8uKG1lc3NhZ2UsIGhhbmRsZXIpO1xyXG59XHJcblxyXG5mdW5jdGlvbiB1cGRhdGVDdXJyZW50U2NlbmVVdWlkKGFyZ3M6IHVua25vd25bXSk6IHZvaWQge1xyXG4gICAgbG9nU3RlcCgndXBkYXRlQ3VycmVudFNjZW5lVXVpZDphcmdzJywgYXJncyk7XHJcblxyXG4gICAgY29uc3QgdXVpZCA9IGFyZ3MuZmluZCgoYXJnKSA9PiB0eXBlb2YgYXJnID09PSAnc3RyaW5nJyAmJiAvXlswLTlhLWYtXXszMiwzNn0kL2kudGVzdChhcmcpKTtcclxuICAgIGlmICh0eXBlb2YgdXVpZCA9PT0gJ3N0cmluZycpIHtcclxuICAgICAgICBjdXJyZW50U2NlbmVVdWlkID0gdXVpZDtcclxuICAgICAgICBsb2dTdGVwKCd1cGRhdGVDdXJyZW50U2NlbmVVdWlkOm1hdGNoZWQnLCB7IHV1aWQgfSk7XHJcbiAgICB9IGVsc2Uge1xyXG4gICAgICAgIGxvZ1N0ZXAoJ3VwZGF0ZUN1cnJlbnRTY2VuZVV1aWQ6bm90LW1hdGNoZWQnKTtcclxuICAgIH1cclxufVxyXG5cclxuY29uc3Qgb25TY2VuZU9wZW5lZCA9ICguLi5hcmdzOiB1bmtub3duW10pID0+IHtcclxuICAgIGxvZ1N0ZXAoJ2V2ZW50Om11bHRpLW9wZW4tc2NlbmUnLCBhcmdzKTtcclxuICAgIHVwZGF0ZUN1cnJlbnRTY2VuZVV1aWQoYXJncyk7XHJcbiAgICBzY2hlZHVsZVN5bmNGcm9tQ3VycmVudFNjZW5lKHsgcmVmcmVzaFNjZW5lV2hlblVuY2hhbmdlZDogdHJ1ZSB9KTtcclxufTtcclxuXHJcbmNvbnN0IG9uU2NlbmVGb2N1c2VkID0gKC4uLmFyZ3M6IHVua25vd25bXSkgPT4ge1xyXG4gICAgbG9nU3RlcCgnZXZlbnQ6bXVsdGktc2NlbmUtZm9jdXMnLCBhcmdzKTtcclxuICAgIHVwZGF0ZUN1cnJlbnRTY2VuZVV1aWQoYXJncyk7XHJcbiAgICBzY2hlZHVsZVN5bmNGcm9tQ3VycmVudFNjZW5lKHsgcmVmcmVzaFNjZW5lV2hlblVuY2hhbmdlZDogdHJ1ZSB9KTtcclxufTtcclxuXHJcbmNvbnN0IG9uU2NlbmVEaXJ0eSA9ICguLi5hcmdzOiB1bmtub3duW10pID0+IHtcclxuICAgIGxvZ1N0ZXAoJ2V2ZW50Om11bHRpLXNjZW5lLWRpcnR5JywgYXJncyk7XHJcbiAgICB1cGRhdGVDdXJyZW50U2NlbmVVdWlkKGFyZ3MpO1xyXG4gICAgc2NoZWR1bGVTeW5jRnJvbUN1cnJlbnRTY2VuZSgpO1xyXG59O1xyXG5cclxuZXhwb3J0IGNvbnN0IG1ldGhvZHM6IHsgW2tleTogc3RyaW5nXTogKC4uLmFyZ3M6IGFueVtdKSA9PiBhbnkgfSA9IHtcclxuICAgIHNob3dMb2coKSB7XHJcbiAgICAgICAgY29uc29sZS5sb2coJ05leHVzIEZyYW1ld29yaycpO1xyXG4gICAgfSxcclxuXHJcbiAgICBhc3luYyBvcGVuSTE4blBhbmVsKCkge1xyXG4gICAgICAgIGF3YWl0IEVkaXRvci5QYW5lbC5vcGVuKGAke1BBQ0tBR0VfTkFNRX0uaTE4bmApO1xyXG4gICAgfSxcclxuXHJcbiAgICBxdWVyeUkxOG5QYW5lbFN0YXRlKCkge1xyXG4gICAgICAgIHJldHVybiB7XHJcbiAgICAgICAgICAgIGJ1bmRsZU5hbWU6IGN1cnJlbnROZXh1c1NldHRpbmdzLmJ1bmRsZU5hbWUsXHJcbiAgICAgICAgICAgIGVkaXRvckxhbmd1YWdlOiBjdXJyZW50TmV4dXNTZXR0aW5ncy5lZGl0b3JMYW5ndWFnZSB8fCBERUZBVUxUX0VESVRPUl9MQU5HVUFHRSxcclxuICAgICAgICAgICAgbGFuZ3VhZ2VzOiBjdXJyZW50STE4bkxhbmd1YWdlcyxcclxuICAgICAgICB9O1xyXG4gICAgfSxcclxuXHJcbiAgICBhc3luYyBzZXRFZGl0b3JMYW5ndWFnZShlZGl0b3JMYW5ndWFnZTogc3RyaW5nKSB7XHJcbiAgICAgICAgY29uc3QgdmFsdWUgPSBhd2FpdCBzYXZlRWRpdG9yTGFuZ3VhZ2UoU3RyaW5nKGVkaXRvckxhbmd1YWdlIHx8ICcnKSk7XHJcbiAgICAgICAgYXdhaXQgcmVmcmVzaEkxOG5Db21wb25lbnRzSW5TY2VuZSgpO1xyXG4gICAgICAgIHJldHVybiB7XHJcbiAgICAgICAgICAgIGJ1bmRsZU5hbWU6IGN1cnJlbnROZXh1c1NldHRpbmdzLmJ1bmRsZU5hbWUsXHJcbiAgICAgICAgICAgIGVkaXRvckxhbmd1YWdlOiB2YWx1ZSxcclxuICAgICAgICAgICAgbGFuZ3VhZ2VzOiBjdXJyZW50STE4bkxhbmd1YWdlcyxcclxuICAgICAgICB9O1xyXG4gICAgfSxcclxuXHJcbiAgICBhc3luYyBzZXRJMThuTGFuZ3VhZ2VzKGxhbmd1YWdlczogdW5rbm93bltdLCBlZGl0b3JMYW5ndWFnZT86IHN0cmluZykge1xyXG4gICAgICAgIGNvbnN0IHZhbHVlcyA9IGF3YWl0IHNhdmVJMThuTGFuZ3VhZ2VzKEFycmF5LmlzQXJyYXkobGFuZ3VhZ2VzKSA/IG5vcm1hbGl6ZUxhbmd1YWdlcyhsYW5ndWFnZXMpIDogW10pO1xyXG4gICAgICAgIGNvbnN0IHByZWZlcnJlZExhbmd1YWdlID0gdHlwZW9mIGVkaXRvckxhbmd1YWdlID09PSAnc3RyaW5nJyAmJiB2YWx1ZXMuaW5jbHVkZXMoZWRpdG9yTGFuZ3VhZ2UpXHJcbiAgICAgICAgICAgID8gZWRpdG9yTGFuZ3VhZ2VcclxuICAgICAgICAgICAgOiB2YWx1ZXMuaW5jbHVkZXMoY3VycmVudE5leHVzU2V0dGluZ3MuZWRpdG9yTGFuZ3VhZ2UpXHJcbiAgICAgICAgICAgICAgICA/IGN1cnJlbnROZXh1c1NldHRpbmdzLmVkaXRvckxhbmd1YWdlXHJcbiAgICAgICAgICAgICAgICA6IHZhbHVlc1swXTtcclxuXHJcbiAgICAgICAgY29uc3QgdmFsdWUgPSBhd2FpdCBzYXZlRWRpdG9yTGFuZ3VhZ2UocHJlZmVycmVkTGFuZ3VhZ2UpO1xyXG4gICAgICAgIGF3YWl0IHJlZnJlc2hJMThuQ29tcG9uZW50c0luU2NlbmUoKTtcclxuICAgICAgICByZXR1cm4ge1xyXG4gICAgICAgICAgICBidW5kbGVOYW1lOiBjdXJyZW50TmV4dXNTZXR0aW5ncy5idW5kbGVOYW1lLFxyXG4gICAgICAgICAgICBlZGl0b3JMYW5ndWFnZTogdmFsdWUsXHJcbiAgICAgICAgICAgIGxhbmd1YWdlczogY3VycmVudEkxOG5MYW5ndWFnZXMsXHJcbiAgICAgICAgfTtcclxuICAgIH0sXHJcblxyXG4gICAgc3luY0N1cnJlbnRTY2VuZSgpIHtcclxuICAgICAgICBsb2dTdGVwKCdtZXRob2Q6c3luY0N1cnJlbnRTY2VuZScpO1xyXG4gICAgICAgIHNjaGVkdWxlU3luY0Zyb21DdXJyZW50U2NlbmUoKTtcclxuICAgIH0sXHJcblxyXG4gICAgYXN5bmMgc3luY09yaWVudGF0aW9uKG9yaWVudGF0aW9uOiB1bmtub3duKSB7XHJcbiAgICAgICAgY29uc3QgdmFsdWUgPSBOdW1iZXIob3JpZW50YXRpb24pO1xyXG4gICAgICAgIGxvZ1N0ZXAoJ21ldGhvZDpzeW5jT3JpZW50YXRpb24nLCB7IG9yaWVudGF0aW9uLCB2YWx1ZSB9KTtcclxuICAgICAgICBjb25zdCBzYXZlZCA9IGF3YWl0IHNhdmVDdXJyZW50U2NlbmUoYGxpdmUgJHtDT01QT05FTlRfTkFNRX0gaW5zcGVjdG9yYCk7XHJcbiAgICAgICAgaWYgKCFzYXZlZCkgcmV0dXJuO1xyXG5cclxuICAgICAgICBhd2FpdCBhcHBseU5leHVzU2V0dGluZ3MoeyAuLi5jdXJyZW50TmV4dXNTZXR0aW5ncywgb3JpZW50YXRpb246IHZhbHVlIH0sIGBTeW5jZWQgZnJvbSBsaXZlICR7Q09NUE9ORU5UX05BTUV9IGluc3BlY3RvcmAsIHtcclxuICAgICAgICAgICAgZm9yY2U6IHRydWUsXHJcbiAgICAgICAgICAgIHJlbG9hZFNjZW5lOiB0cnVlLFxyXG4gICAgICAgICAgICByZWZyZXNoU2NlbmVXaGVuVW5jaGFuZ2VkOiB0cnVlLFxyXG4gICAgICAgIH0pO1xyXG4gICAgfSxcclxuXHJcbiAgICBhc3luYyBzeW5jTmV4dXNTZXR0aW5ncyhzZXR0aW5nczogUGFydGlhbDxOZXh1c1NldHRpbmdzRGF0YT4pIHtcclxuICAgICAgICBsb2dJMThuU3RlcCgnbWV0aG9kOnN5bmNOZXh1c1NldHRpbmdzJywgeyBzZXR0aW5ncyB9KTtcclxuICAgICAgICBjb25zdCBzYXZlZCA9IGF3YWl0IHNhdmVDdXJyZW50U2NlbmUoYGxpdmUgJHtDT01QT05FTlRfTkFNRX0gaW5zcGVjdG9yYCk7XHJcbiAgICAgICAgaWYgKCFzYXZlZCkgcmV0dXJuO1xyXG5cclxuICAgICAgICBhd2FpdCBhcHBseU5leHVzU2V0dGluZ3ModXBkYXRlQ3VycmVudE5leHVzU2V0dGluZ3Moc2V0dGluZ3MpLCBgU3luY2VkIGZyb20gbGl2ZSAke0NPTVBPTkVOVF9OQU1FfSBpbnNwZWN0b3JgLCB7XHJcbiAgICAgICAgICAgIGZvcmNlOiB0cnVlLFxyXG4gICAgICAgICAgICByZWxvYWRTY2VuZTogdHJ1ZSxcclxuICAgICAgICAgICAgcmVmcmVzaFNjZW5lV2hlblVuY2hhbmdlZDogdHJ1ZSxcclxuICAgICAgICB9KTtcclxuICAgIH0sXHJcblxyXG4gICAgcXVlcnlJMThuVGV4dChrZXk6IHN0cmluZywgcGFyYW1zPzogUmVjb3JkPHN0cmluZywgdW5rbm93bj4pIHtcclxuICAgICAgICBpZiAoIWtleSkgcmV0dXJuICcnO1xyXG4gICAgICAgIGxvZ0kxOG5TdGVwKCdtZXRob2Q6cXVlcnlJMThuVGV4dCcsIHsga2V5LCBoYXNQYXJhbXM6ICEhcGFyYW1zIH0pO1xyXG4gICAgICAgIHJldHVybiBxdWVyeUkxOG5UZXh0KGtleSwgcGFyYW1zKTtcclxuICAgIH0sXHJcblxyXG4gICAgcXVlcnlJMThuRWRpdG9yU3RhdGUoKSB7XHJcbiAgICAgICAgcmV0dXJuIHtcclxuICAgICAgICAgICAgcmV2aXNpb246IGkxOG5SZXZpc2lvbixcclxuICAgICAgICAgICAgYnVuZGxlTmFtZTogY3VycmVudE5leHVzU2V0dGluZ3MuYnVuZGxlTmFtZSxcclxuICAgICAgICAgICAgZWRpdG9yTGFuZ3VhZ2U6IGN1cnJlbnROZXh1c1NldHRpbmdzLmVkaXRvckxhbmd1YWdlIHx8IERFRkFVTFRfRURJVE9SX0xBTkdVQUdFLFxyXG4gICAgICAgIH07XHJcbiAgICB9LFxyXG5cclxuICAgIHBhcnNlSTE4blNwcml0ZUFzc2V0KHV1aWQ6IHN0cmluZykge1xyXG4gICAgICAgIHJldHVybiBwYXJzZUkxOG5TcHJpdGVBc3NldChTdHJpbmcodXVpZCB8fCAnJykpO1xyXG4gICAgfSxcclxuXHJcbiAgICBxdWVyeUkxOG5TcHJpdGVBc3NldChidW5kbGVOYW1lOiBzdHJpbmcsIHJlbGF0aXZlUGF0aDogc3RyaW5nKSB7XHJcbiAgICAgICAgcmV0dXJuIHF1ZXJ5STE4blNwcml0ZUFzc2V0KFN0cmluZyhidW5kbGVOYW1lIHx8ICcnKSwgU3RyaW5nKHJlbGF0aXZlUGF0aCB8fCAnJykpO1xyXG4gICAgfSxcclxuXHJcbiAgICBwYXJzZUkxOG5Bc3NldCh1dWlkOiBzdHJpbmcpIHtcclxuICAgICAgICByZXR1cm4gcGFyc2VJMThuTG9jYWxpemVkQXNzZXQoU3RyaW5nKHV1aWQgfHwgJycpKTtcclxuICAgIH0sXHJcblxyXG4gICAgJ3BhcnNlLWkxOG4tYXNzZXQnKHV1aWQ6IHN0cmluZykge1xyXG4gICAgICAgIHJldHVybiBwYXJzZUkxOG5Mb2NhbGl6ZWRBc3NldChTdHJpbmcodXVpZCB8fCAnJykpO1xyXG4gICAgfSxcclxuXHJcbiAgICBxdWVyeUkxOG5TcGluZUFzc2V0KGJ1bmRsZU5hbWU6IHN0cmluZywgcmVsYXRpdmVQYXRoOiBzdHJpbmcpIHtcclxuICAgICAgICByZXR1cm4gcXVlcnlJMThuU3BpbmVBc3NldChTdHJpbmcoYnVuZGxlTmFtZSB8fCAnJyksIFN0cmluZyhyZWxhdGl2ZVBhdGggfHwgJycpKTtcclxuICAgIH0sXHJcblxyXG4gICAgJ3F1ZXJ5LWkxOG4tc3BpbmUtYXNzZXQnKGJ1bmRsZU5hbWU6IHN0cmluZywgcmVsYXRpdmVQYXRoOiBzdHJpbmcpIHtcclxuICAgICAgICByZXR1cm4gcXVlcnlJMThuU3BpbmVBc3NldChTdHJpbmcoYnVuZGxlTmFtZSB8fCAnJyksIFN0cmluZyhyZWxhdGl2ZVBhdGggfHwgJycpKTtcclxuICAgIH0sXHJcblxyXG4gICAgcXVlcnlJMThuRHJhZ29uQm9uZXNBc3NldChidW5kbGVOYW1lOiBzdHJpbmcsIHJlbGF0aXZlUGF0aDogc3RyaW5nKSB7XHJcbiAgICAgICAgcmV0dXJuIHF1ZXJ5STE4bkRyYWdvbkJvbmVzQXNzZXQoU3RyaW5nKGJ1bmRsZU5hbWUgfHwgJycpLCBTdHJpbmcocmVsYXRpdmVQYXRoIHx8ICcnKSk7XHJcbiAgICB9LFxyXG5cclxuICAgICdxdWVyeS1pMThuLWRyYWdvbi1ib25lcy1hc3NldCcoYnVuZGxlTmFtZTogc3RyaW5nLCByZWxhdGl2ZVBhdGg6IHN0cmluZykge1xyXG4gICAgICAgIHJldHVybiBxdWVyeUkxOG5EcmFnb25Cb25lc0Fzc2V0KFN0cmluZyhidW5kbGVOYW1lIHx8ICcnKSwgU3RyaW5nKHJlbGF0aXZlUGF0aCB8fCAnJykpO1xyXG4gICAgfSxcclxuXHJcbiAgICBxdWVyeUkxOG5EcmFnb25Cb25lc0F0bGFzQXNzZXQoYnVuZGxlTmFtZTogc3RyaW5nLCByZWxhdGl2ZVBhdGg6IHN0cmluZykge1xyXG4gICAgICAgIHJldHVybiBxdWVyeUkxOG5EcmFnb25Cb25lc0F0bGFzQXNzZXQoU3RyaW5nKGJ1bmRsZU5hbWUgfHwgJycpLCBTdHJpbmcocmVsYXRpdmVQYXRoIHx8ICcnKSk7XHJcbiAgICB9LFxyXG5cclxuICAgICdxdWVyeS1pMThuLWRyYWdvbi1ib25lcy1hdGxhcy1hc3NldCcoYnVuZGxlTmFtZTogc3RyaW5nLCByZWxhdGl2ZVBhdGg6IHN0cmluZykge1xyXG4gICAgICAgIHJldHVybiBxdWVyeUkxOG5EcmFnb25Cb25lc0F0bGFzQXNzZXQoU3RyaW5nKGJ1bmRsZU5hbWUgfHwgJycpLCBTdHJpbmcocmVsYXRpdmVQYXRoIHx8ICcnKSk7XHJcbiAgICB9LFxyXG5cclxuICAgIG9uU2NlbmVSZWFkeSgpIHtcclxuICAgICAgICBsb2dTdGVwKCdtZXRob2Q6b25TY2VuZVJlYWR5Jyk7XHJcbiAgICAgICAgc2NoZWR1bGVTeW5jRnJvbUN1cnJlbnRTY2VuZSh7IHJlZnJlc2hTY2VuZVdoZW5VbmNoYW5nZWQ6IHRydWUgfSk7XHJcbiAgICB9LFxyXG5cclxuICAgIGFzeW5jIHN3aXRjaExhbmRzY2FwZSgpIHtcclxuICAgICAgICBhd2FpdCBhcHBseURlc2lnblJlc29sdXRpb24oTEFORFNDQVBFLCAnTWFudWFsIGxhbmRzY2FwZSBzd2l0Y2gnKTtcclxuICAgIH0sXHJcblxyXG4gICAgYXN5bmMgc3dpdGNoUG9ydHJhaXQoKSB7XHJcbiAgICAgICAgYXdhaXQgYXBwbHlEZXNpZ25SZXNvbHV0aW9uKFBPUlRSQUlULCAnTWFudWFsIHBvcnRyYWl0IHN3aXRjaCcpO1xyXG4gICAgfSxcclxufTtcclxuXHJcbi8qKlxyXG4gKiBAZW4gTWV0aG9kIFRyaWdnZXJlZCBvbiBFeHRlbnNpb24gU3RhcnR1cFxyXG4gKiBAemgg5omp5bGV5ZCv5Yqo5pe26Kem5Y+R55qE5pa55rOVXHJcbiAqL1xyXG5leHBvcnQgZnVuY3Rpb24gbG9hZCgpIHtcclxuICAgIGNvbnNvbGUubG9nKGBbJHtQQUNLQUdFX05BTUV9XSBsb2FkICR7QlVJTERfVEFHfWApO1xyXG4gICAgYWRkQnJvYWRjYXN0TGlzdGVuZXIoJ211bHRpLW9wZW4tc2NlbmUnLCBvblNjZW5lT3BlbmVkKTtcclxuICAgIGFkZEJyb2FkY2FzdExpc3RlbmVyKCdtdWx0aS1zY2VuZS1mb2N1cycsIG9uU2NlbmVGb2N1c2VkKTtcclxuICAgIGFkZEJyb2FkY2FzdExpc3RlbmVyKCdtdWx0aS1zY2VuZS1kaXJ0eScsIG9uU2NlbmVEaXJ0eSk7XHJcbiAgICB2b2lkIGluaXRpYWxpemVFZGl0b3JMYW5ndWFnZSgpLmZpbmFsbHkoKCkgPT4ge1xyXG4gICAgICAgIHNjaGVkdWxlU3luY0Zyb21DdXJyZW50U2NlbmUoeyByZWZyZXNoU2NlbmVXaGVuVW5jaGFuZ2VkOiB0cnVlIH0pO1xyXG4gICAgfSk7XHJcbn1cclxuXHJcbi8qKlxyXG4gKiBAZW4gTWV0aG9kIHRyaWdnZXJlZCB3aGVuIHVuaW5zdGFsbGluZyB0aGUgZXh0ZW5zaW9uXHJcbiAqIEB6aCDljbjovb3mianlsZXml7bop6blj5HnmoTmlrnms5VcclxuICovXHJcbmV4cG9ydCBmdW5jdGlvbiB1bmxvYWQoKSB7XHJcbiAgICBsb2dTdGVwKCd1bmxvYWQ6c3RhcnQnKTtcclxuXHJcbiAgICBpZiAoc3luY1RpbWVyKSB7XHJcbiAgICAgICAgY2xlYXJUaW1lb3V0KHN5bmNUaW1lcik7XHJcbiAgICAgICAgc3luY1RpbWVyID0gdW5kZWZpbmVkO1xyXG4gICAgfVxyXG5cclxuICAgIHJlbW92ZUJyb2FkY2FzdExpc3RlbmVyKCdtdWx0aS1vcGVuLXNjZW5lJywgb25TY2VuZU9wZW5lZCk7XHJcbiAgICByZW1vdmVCcm9hZGNhc3RMaXN0ZW5lcignbXVsdGktc2NlbmUtZm9jdXMnLCBvblNjZW5lRm9jdXNlZCk7XHJcbiAgICByZW1vdmVCcm9hZGNhc3RMaXN0ZW5lcignbXVsdGktc2NlbmUtZGlydHknLCBvblNjZW5lRGlydHkpO1xyXG59XHJcbiJdfQ==