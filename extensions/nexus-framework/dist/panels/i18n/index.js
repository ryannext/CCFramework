"use strict";
const DEFAULT_LANGUAGE = 'zh_CN';
let draft = {
    bundleName: '',
    editorLanguage: DEFAULT_LANGUAGE,
    languages: [DEFAULT_LANGUAGE],
};
const template = `
<section class="i18n-panel">
    <header>
        <div>
            <h1>i18n</h1>
            <p>Editor preview language for opened scenes and prefabs.</p>
        </div>
        <button class="add" title="Add language">+</button>
    </header>
    <main>
        <div class="list"></div>
        <div class="row">
            <span class="label">Directory</span>
            <code>assets/languages/{language}/{bundle}</code>
        </div>
        <div class="row">
            <span class="label">Current</span>
            <code class="current">Waiting for scene sync...</code>
        </div>
    </main>
</section>
`;
const style = `
.i18n-panel {
    box-sizing: border-box;
    height: 100%;
    padding: 16px;
    color: var(--color-normal-contrast);
    background: var(--color-normal-fill);
    font: 13px/1.5 sans-serif;
}

header {
    display: grid;
    grid-template-columns: 1fr auto;
    gap: 12px;
    align-items: start;
    margin-bottom: 14px;
}

h1 {
    margin: 0 0 4px;
    font-size: 18px;
    font-weight: 600;
}

p {
    margin: 0;
    color: var(--color-normal-contrast-weakest);
}

.add {
    width: 28px;
    height: 28px;
    padding: 0;
    font-size: 18px;
    line-height: 26px;
}

.list {
    display: grid;
    gap: 6px;
    margin-bottom: 14px;
}

.language-row {
    display: grid;
    grid-template-columns: 24px minmax(120px, 1fr) 28px;
    gap: 8px;
    align-items: center;
}

.language-radio {
    justify-self: center;
}

.language-input {
    box-sizing: border-box;
    min-width: 0;
    height: 28px;
    padding: 0 8px;
    color: var(--color-normal-contrast);
    background: var(--color-normal-fill-important);
    border: 1px solid var(--color-normal-border);
    border-radius: 3px;
}

.language-delete {
    width: 28px;
    height: 28px;
    padding: 0;
}

.row {
    display: grid;
    grid-template-columns: 88px 1fr;
    gap: 12px;
    align-items: center;
    padding: 10px 0;
    border-top: 1px solid var(--color-normal-border);
}

.label {
    color: var(--color-normal-contrast-weaker);
}

button {
    color: var(--color-normal-contrast);
    background: var(--color-normal-fill-emphasis);
    border: 1px solid var(--color-normal-border);
    border-radius: 3px;
}

button:disabled {
    opacity: 0.45;
}

code {
    overflow-wrap: anywhere;
    color: var(--color-primary-fill);
}
`;
function setDraftFromState(state) {
    const languages = normalizeLanguages(state.languages);
    draft = {
        bundleName: state.bundleName || '',
        editorLanguage: languages.includes(state.editorLanguage) ? state.editorLanguage : languages[0],
        languages,
    };
}
function render($) {
    if ($.list) {
        $.list.innerHTML = '';
        draft.languages.forEach((language, index) => {
            var _a;
            (_a = $.list) === null || _a === void 0 ? void 0 : _a.appendChild(createLanguageRow($, language, index));
        });
    }
    if ($.current) {
        $.current.textContent = `${draft.editorLanguage || DEFAULT_LANGUAGE} / ${draft.bundleName || 'no bundle'}`;
    }
}
function createLanguageRow($, language, index) {
    const row = document.createElement('div');
    row.className = 'language-row';
    const radio = document.createElement('input');
    radio.className = 'language-radio';
    radio.type = 'radio';
    radio.name = 'editor-language';
    radio.checked = draft.editorLanguage === language;
    radio.addEventListener('change', () => {
        draft.editorLanguage = draft.languages[index] || DEFAULT_LANGUAGE;
        render($);
        void saveNow($);
    });
    const input = document.createElement('input');
    input.className = 'language-input';
    input.value = language;
    input.spellcheck = false;
    input.addEventListener('input', () => {
        const oldLanguage = draft.languages[index];
        const nextLanguage = input.value.trim();
        draft.languages[index] = nextLanguage;
        if (draft.editorLanguage === oldLanguage) {
            draft.editorLanguage = nextLanguage;
        }
    });
    input.addEventListener('blur', () => {
        void saveNow($);
    });
    const remove = document.createElement('button');
    remove.className = 'language-delete';
    remove.textContent = '-';
    remove.title = 'Remove language';
    remove.disabled = draft.languages.length <= 1;
    remove.addEventListener('click', () => {
        const removed = draft.languages[index];
        draft.languages.splice(index, 1);
        draft.languages = normalizeLanguages(draft.languages);
        if (draft.editorLanguage === removed || !draft.languages.includes(draft.editorLanguage)) {
            draft.editorLanguage = draft.languages[0];
        }
        render($);
        void saveNow($);
    });
    row.appendChild(radio);
    row.appendChild(input);
    row.appendChild(remove);
    return row;
}
async function saveNow($) {
    const languages = normalizeLanguages(draft.languages);
    draft.languages = languages;
    if (!draft.editorLanguage || !languages.includes(draft.editorLanguage)) {
        draft.editorLanguage = languages[0];
    }
    const state = await Editor.Message.request('nexus-framework', 'set-i18n-languages', languages, draft.editorLanguage);
    setDraftFromState(state);
    render($);
}
function normalizeLanguages(languages) {
    const values = languages
        .map((language) => language.trim())
        .filter(Boolean);
    const uniqueValues = values.filter((language, index) => values.indexOf(language) === index);
    return uniqueValues.length > 0 ? uniqueValues : [DEFAULT_LANGUAGE];
}
function nextLanguageName() {
    let index = 1;
    let value = `lang_${index}`;
    while (draft.languages.includes(value)) {
        index++;
        value = `lang_${index}`;
    }
    return value;
}
module.exports = Editor.Panel.define({
    template,
    style,
    $: {
        root: '.i18n-panel',
        add: '.add',
        list: '.list',
        current: '.current',
    },
    async ready() {
        var _a;
        const refreshState = async () => {
            const state = await Editor.Message.request('nexus-framework', 'query-i18n-panel-state');
            setDraftFromState(state);
            render(this.$);
        };
        (_a = this.$.add) === null || _a === void 0 ? void 0 : _a.addEventListener('click', () => {
            draft.languages.push(nextLanguageName());
            draft.editorLanguage = draft.languages[draft.languages.length - 1];
            render(this.$);
            void saveNow(this.$);
        });
        await refreshState();
    },
});
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiaW5kZXguanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyIuLi8uLi8uLi9zb3VyY2UvcGFuZWxzL2kxOG4vaW5kZXgudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6IjtBQW1CQSxNQUFNLGdCQUFnQixHQUFHLE9BQU8sQ0FBQztBQUNqQyxJQUFJLEtBQUssR0FBZTtJQUNwQixVQUFVLEVBQUUsRUFBRTtJQUNkLGNBQWMsRUFBRSxnQkFBZ0I7SUFDaEMsU0FBUyxFQUFFLENBQUMsZ0JBQWdCLENBQUM7Q0FDaEMsQ0FBQztBQUVGLE1BQU0sUUFBUSxHQUFHOzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Q0FxQmhCLENBQUM7QUFFRixNQUFNLEtBQUssR0FBRzs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7Ozs7O0NBbUdiLENBQUM7QUE2QkYsU0FBUyxpQkFBaUIsQ0FBQyxLQUFxQjtJQUM1QyxNQUFNLFNBQVMsR0FBRyxrQkFBa0IsQ0FBQyxLQUFLLENBQUMsU0FBUyxDQUFDLENBQUM7SUFDdEQsS0FBSyxHQUFHO1FBQ0osVUFBVSxFQUFFLEtBQUssQ0FBQyxVQUFVLElBQUksRUFBRTtRQUNsQyxjQUFjLEVBQUUsU0FBUyxDQUFDLFFBQVEsQ0FBQyxLQUFLLENBQUMsY0FBYyxDQUFDLENBQUMsQ0FBQyxDQUFDLEtBQUssQ0FBQyxjQUFjLENBQUMsQ0FBQyxDQUFDLFNBQVMsQ0FBQyxDQUFDLENBQUM7UUFDOUYsU0FBUztLQUNaLENBQUM7QUFDTixDQUFDO0FBRUQsU0FBUyxNQUFNLENBQUMsQ0FBZ0I7SUFDNUIsSUFBSSxDQUFDLENBQUMsSUFBSSxFQUFFLENBQUM7UUFDVCxDQUFDLENBQUMsSUFBSSxDQUFDLFNBQVMsR0FBRyxFQUFFLENBQUM7UUFDdEIsS0FBSyxDQUFDLFNBQVMsQ0FBQyxPQUFPLENBQUMsQ0FBQyxRQUFRLEVBQUUsS0FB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O0tBQ3RCO0lBQ0QsS0FBSyxDQUFDLEtBQUs7O1FBQ1AsTUFBTSxZQUFZLEdBQUcsS0FBSyxJQUFJLEVBQUU7WUFDNUIsTUFBTSxLQUFLLEdBQUcsTUFBTSxNQUFNLENBQUMsT0FBTyxDQUFDLE9BQU8sQ0FBQyxpQkFBaUIsRUFBRSx3QkFBd0IsQ0FBbUIsQ0FBQztZQUMxRyxpQkFBaUIsQ0FBQyxLQUFLLENBQUMsQ0FBQztZQUN6QixNQUFNLENBQUMsSUFBSSxDQUFDLENBQUMsQ0FBQyxDQUFDO1FBQ25CLENBQUMsQ0FBQztRQUVGLE1BQUEsSUFBSSxDQUFDLENBQUMsQ0FBQyxHQUFHLDBDQUFFLGdCQUFnQixDQUFDLE9BQU8sRUFBRSxHQUFHLEVBQUU7WUFDdkMsS0FBSyxDQUFDLFNBQVMsQ0FBQyxJQUFJLENBQUMsZ0JBQWdCLEVBQUUsQ0FBQyxDQUFDO1lBQ3pDLEtBQUssQ0FBQyxjQUFjLEdBQUcsS0FBSyxDQUFDLFNBQVMsQ0FBQyxLQUFLLENBQUMsU0FBUyxDQUFDLE1BQU0sR0FBRyxDQUFDLENBQUMsQ0FBQztZQUNuRSxNQUFNLENBQUMsSUFBSSxDQUFDLENBQUMsQ0FBQyxDQUFDO1lBQ2YsS0FBSyxPQUFPLENBQUMsSUFBSSxDQUFDLENBQUMsQ0FBQyxDQUFDO1FBQ3pCLENBQUMsQ0FBQyxDQUFDO1FBRUgsTUFBTSxZQUFZLEVBQUUsQ0FBQztJQUN6QixDQUFDO0NBQ0osQ0FBQyxDQUFDIiwic291cmNlc0NvbnRlbnQiOlsidHlwZSBQYW5lbFNlbGVjdG9yID0ge1xyXG4gICAgcm9vdDogSFRNTEVsZW1lbnQgfCBudWxsO1xyXG4gICAgYWRkOiBIVE1MRWxlbWVudCB8IG51bGw7XHJcbiAgICBsaXN0OiBIVE1MRWxlbWVudCB8IG51bGw7XHJcbiAgICBjdXJyZW50OiBIVE1MRWxlbWVudCB8IG51bGw7XHJcbn07XHJcblxyXG50eXBlIEkxOG5QYW5lbFN0YXRlID0ge1xyXG4gICAgYnVuZGxlTmFtZTogc3RyaW5nO1xyXG4gICAgZWRpdG9yTGFuZ3VhZ2U6IHN0cmluZztcclxuICAgIGxhbmd1YWdlczogc3RyaW5nW107XHJcbn07XHJcblxyXG50eXBlIERyYWZ0U3RhdGUgPSB7XHJcbiAgICBidW5kbGVOYW1lOiBzdHJpbmc7XHJcbiAgICBlZGl0b3JMYW5ndWFnZTogc3RyaW5nO1xyXG4gICAgbGFuZ3VhZ2VzOiBzdHJpbmdbXTtcclxufTtcclxuXHJcbmNvbnN0IERFRkFVTFRfTEFOR1VBR0UgPSAnemhfQ04nO1xyXG5sZXQgZHJhZnQ6IERyYWZ0U3RhdGUgPSB7XHJcbiAgICBidW5kbGVOYW1lOiAnJyxcclxuICAgIGVkaXRvckxhbmd1YWdlOiBERUZBVUxUX0xBTkdVQUdFLFxyXG4gICAgbGFuZ3VhZ2VzOiBbREVGQVVMVF9MQU5HVUFHRV0sXHJcbn07XHJcblxyXG5jb25zdCB0ZW1wbGF0ZSA9IGBcclxuPHNlY3Rpb24gY2xhc3M9XCJpMThuLXBhbmVsXCI+XHJcbiAgICA8aGVhZGVyPlxyXG4gICAgICAgIDxkaXY+XHJcbiAgICAgICAgICAgIDxoMT5pMThuPC9oMT5cclxuICAgICAgICAgICAgPHA+RWRpdG9yIHByZXZpZXcgbGFuZ3VhZ2UgZm9yIG9wZW5lZCBzY2VuZXMgYW5kIHByZWZhYnMuPC9wPlxyXG4gICAgICAgIDwvZGl2PlxyXG4gICAgICAgIDxidXR0b24gY2xhc3M9XCJhZGRcIiB0aXRsZT1cIkFkZCBsYW5ndWFnZVwiPis8L2J1dHRvbj5cclxuICAgIDwvaGVhZGVyPlxyXG4gICAgPG1haW4+XHJcbiAgICAgICAgPGRpdiBjbGFzcz1cImxpc3RcIj48L2Rpdj5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwicm93XCI+XHJcbiAgICAgICAgICAgIDxzcGFuIGNsYXNzPVwibGFiZWxcIj5EaXJlY3Rvcnk8L3NwYW4+XHJcbiAgICAgICAgICAgIDxjb2RlPmFzc2V0cy9sYW5ndWFnZXMve2xhbmd1YWdlfS97YnVuZGxlfTwvY29kZT5cclxuICAgICAgICA8L2Rpdj5cclxuICAgICAgICA8ZGl2IGNsYXNzPVwicm93XCI+XHJcbiAgICAgICAgICAgIDxzcGFuIGNsYXNzPVwibGFiZWxcIj5DdXJyZW50PC9zcGFuPlxyXG4gICAgICAgICAgICA8Y29kZSBjbGFzcz1cImN1cnJlbnRcIj5XYWl0aW5nIGZvciBzY2VuZSBzeW5jLi4uPC9jb2RlPlxyXG4gICAgICAgIDwvZGl2PlxyXG4gICAgPC9tYWluPlxyXG48L3NlY3Rpb24+XHJcbmA7XHJcblxyXG5jb25zdCBzdHlsZSA9IGBcclxuLmkxOG4tcGFuZWwge1xyXG4gICAgYm94LXNpemluZzogYm9yZGVyLWJveDtcclxuICAgIGhlaWdodDogMTAwJTtcclxuICAgIHBhZGRpbmc6IDE2cHg7XHJcbiAgICBjb2xvcjogdmFyKC0tY29sb3Itbm9ybWFsLWNvbnRyYXN0KTtcclxuICAgIGJhY2tncm91bmQ6IHZhcigtLWNvbG9yLW5vcm1hbC1maWxsKTtcclxuICAgIGZvbnQ6IDEzcHgvMS41IHNhbnMtc2VyaWY7XHJcbn1cclxuXHJcbmhlYWRlciB7XHJcbiAgICBkaXNwbGF5OiBncmlkO1xyXG4gICAgZ3JpZC10ZW1wbGF0ZS1jb2x1bW5zOiAxZnIgYXV0bztcclxuICAgIGdhcDogMTJweDtcclxuICAgIGFsaWduLWl0ZW1zOiBzdGFydDtcclxuICAgIG1hcmdpbi1ib3R0b206IDE0cHg7XHJcbn1cclxuXHJcbmgxIHtcclxuICAgIG1hcmdpbjogMCAwIDRweDtcclxuICAgIGZvbnQtc2l6ZTogMThweDtcclxuICAgIGZvbnQtd2VpZ2h0OiA2MDA7XHJcbn1cclxuXHJcbnAge1xyXG4gICAgbWFyZ2luOiAwO1xyXG4gICAgY29sb3I6IHZhcigtLWNvbG9yLW5vcm1hbC1jb250cmFzdC13ZWFrZXN0KTtcclxufVxyXG5cclxuLmFkZCB7XHJcbiAgICB3aWR0aDogMjhweDtcclxuICAgIGhlaWdodDogMjhweDtcclxuICAgIHBhZGRpbmc6IDA7XHJcbiAgICBmb250LXNpemU6IDE4cHg7XHJcbiAgICBsaW5lLWhlaWdodDogMjZweDtcclxufVxyXG5cclxuLmxpc3Qge1xyXG4gICAgZGlzcGxheTogZ3JpZDtcclxuICAgIGdhcDogNnB4O1xyXG4gICAgbWFyZ2luLWJvdHRvbTogMTRweDtcclxufVxyXG5cclxuLmxhbmd1YWdlLXJvdyB7XHJcbiAgICBkaXNwbGF5OiBncmlkO1xyXG4gICAgZ3JpZC10ZW1wbGF0ZS1jb2x1bW5zOiAyNHB4IG1pbm1heCgxMjBweCwgMWZyKSAyOHB4O1xyXG4gICAgZ2FwOiA4cHg7XHJcbiAgICBhbGlnbi1pdGVtczogY2VudGVyO1xyXG59XHJcblxyXG4ubGFuZ3VhZ2UtcmFkaW8ge1xyXG4gICAganVzdGlmeS1zZWxmOiBjZW50ZXI7XHJcbn1cclxuXHJcbi5sYW5ndWFnZS1pbnB1dCB7XHJcbiAgICBib3gtc2l6aW5nOiBib3JkZXItYm94O1xyXG4gICAgbWluLXdpZHRoOiAwO1xyXG4gICAgaGVpZ2h0OiAyOHB4O1xyXG4gICAgcGFkZGluZzogMCA4cHg7XHJcbiAgICBjb2xvcjogdmFyKC0tY29sb3Itbm9ybWFsLWNvbnRyYXN0KTtcclxuICAgIGJhY2tncm91bmQ6IHZhcigtLWNvbG9yLW5vcm1hbC1maWxsLWltcG9ydGFudCk7XHJcbiAgICBib3JkZXI6IDFweCBzb2xpZCB2YXIoLS1jb2xvci1ub3JtYWwtYm9yZGVyKTtcclxuICAgIGJvcmRlci1yYWRpdXM6IDNweDtcclxufVxyXG5cclxuLmxhbmd1YWdlLWRlbGV0ZSB7XHJcbiAgICB3aWR0aDogMjhweDtcclxuICAgIGhlaWdodDogMjhweDtcclxuICAgIHBhZGRpbmc6IDA7XHJcbn1cclxuXHJcbi5yb3cge1xyXG4gICAgZGlzcGxheTogZ3JpZDtcclxuICAgIGdyaWQtdGVtcGxhdGUtY29sdW1uczogODhweCAxZnI7XHJcbiAgICBnYXA6IDEycHg7XHJcbiAgICBhbGlnbi1pdGVtczogY2VudGVyO1xyXG4gICAgcGFkZGluZzogMTBweCAwO1xyXG4gICAgYm9yZGVyLXRvcDogMXB4IHNvbGlkIHZhcigtLWNvbG9yLW5vcm1hbC1ib3JkZXIpO1xyXG59XHJcblxyXG4ubGFiZWwge1xyXG4gICAgY29sb3I6IHZhcigtLWNvbG9yLW5vcm1hbC1jb250cmFzdC13ZWFrZXIpO1xyXG59XHJcblxyXG5idXR0b24ge1xyXG4gICAgY29sb3I6IHZhcigtLWNvbG9yLW5vcm1hbC1jb250cmFzdCk7XHJcbiAgICBiYWNrZ3JvdW5kOiB2YXIoLS1jb2xvci1ub3JtYWwtZmlsbC1lbXBoYXNpcyk7XHJcbiAgICBib3JkZXI6IDFweCBzb2xpZCB2YXIoLS1jb2xvci1ub3JtYWwtYm9yZGVyKTtcclxuICAgIGJvcmRlci1yYWRpdXM6IDNweDtcclxufVxyXG5cclxuYnV0dG9uOmRpc2FibGVkIHtcclxuICAgIG9wYWNpdHk6IDAuNDU7XHJcbn1cclxuXHJcbmNvZGUge1xyXG4gICAgb3ZlcmZsb3ctd3JhcDogYW55d2hlcmU7XHJcbiAgICBjb2xvcjogdmFyKC0tY29sb3ItcHJpbWFyeS1maWxsKTtcclxufVxyXG5gO1xyXG5cclxuZXhwb3J0ID0gRWRpdG9yLlBhbmVsLmRlZmluZSh7XHJcbiAgICB0ZW1wbGF0ZSxcclxuICAgIHN0eWxlLFxyXG4gICAgJDoge1xyXG4gICAgICAgIHJvb3Q6ICcuaTE4bi1wYW5lbCcsXHJcbiAgICAgICAgYWRkOiAnLmFkZCcsXHJcbiAgICAgICAgbGlzdDogJy5saXN0JyxcclxuICAgICAgICBjdXJyZW50OiAnLmN1cnJlbnQnLFxyXG4gICAgfSxcclxuICAgIGFzeW5jIHJlYWR5KCkge1xyXG4gICAgICAgIGNvbnN0IHJlZnJlc2hTdGF0ZSA9IGFzeW5jICgpID0+IHtcclxuICAgICAgICAgICAgY29uc3Qgc3RhdGUgPSBhd2FpdCBFZGl0b3IuTWVzc2FnZS5yZXF1ZXN0KCduZXh1cy1mcmFtZXdvcmsnLCAncXVlcnktaTE4bi1wYW5lbC1zdGF0ZScpIGFzIEkxOG5QYW5lbFN0YXRlO1xyXG4gICAgICAgICAgICBzZXREcmFmdEZyb21TdGF0ZShzdGF0ZSk7XHJcbiAgICAgICAgICAgIHJlbmRlcih0aGlzLiQpO1xyXG4gICAgICAgIH07XHJcblxyXG4gICAgICAgIHRoaXMuJC5hZGQ/LmFkZEV2ZW50TGlzdGVuZXIoJ2NsaWNrJywgKCkgPT4ge1xyXG4gICAgICAgICAgICBkcmFmdC5sYW5ndWFnZXMucHVzaChuZXh0TGFuZ3VhZ2VOYW1lKCkpO1xyXG4gICAgICAgICAgICBkcmFmdC5lZGl0b3JMYW5ndWFnZSA9IGRyYWZ0Lmxhbmd1YWdlc1tkcmFmdC5sYW5ndWFnZXMubGVuZ3RoIC0gMV07XHJcbiAgICAgICAgICAgIHJlbmRlcih0aGlzLiQpO1xyXG4gICAgICAgICAgICB2b2lkIHNhdmVOb3codGhpcy4kKTtcclxuICAgICAgICB9KTtcclxuXHJcbiAgICAgICAgYXdhaXQgcmVmcmVzaFN0YXRlKCk7XHJcbiAgICB9LFxyXG59KTtcclxuXHJcbmZ1bmN0aW9uIHNldERyYWZ0RnJvbVN0YXRlKHN0YXRlOiBJMThuUGFuZWxTdGF0ZSk6IHZvaWQge1xyXG4gICAgY29uc3QgbGFuZ3VhZ2VzID0gbm9ybWFsaXplTGFuZ3VhZ2VzKHN0YXRlLmxhbmd1YWdlcyk7XHJcbiAgICBkcmFmdCA9IHtcclxuICAgICAgICBidW5kbGVOYW1lOiBzdGF0ZS5idW5kbGVOYW1lIHx8ICcnLFxyXG4gICAgICAgIGVkaXRvckxhbmd1YWdlOiBsYW5ndWFnZXMuaW5jbHVkZXMoc3RhdGUuZWRpdG9yTGFuZ3VhZ2UpID8gc3RhdGUuZWRpdG9yTGFuZ3VhZ2UgOiBsYW5ndWFnZXNbMF0sXHJcbiAgICAgICAgbGFuZ3VhZ2VzLFxyXG4gICAgfTtcclxufVxyXG5cclxuZnVuY3Rpb24gcmVuZGVyKCQ6IFBhbmVsU2VsZWN0b3IpOiB2b2lkIHtcclxuICAgIGlmICgkLmxpc3QpIHtcclxuICAgICAgICAkLmxpc3QuaW5uZXJIVE1MID0gJyc7XHJcbiAgICAgICAgZHJhZnQubGFuZ3VhZ2VzLmZvckVhY2goKGxhbmd1YWdlLCBpbmRleCkgPT4ge1xyXG4gICAgICAgICAgICAkLmxpc3Q/LmFwcGVuZENoaWxkKGNyZWF0ZUxhbmd1YWdlUm93KCQsIGxhbmd1YWdlLCBpbmRleCkpO1xyXG4gICAgICAgIH0pO1xyXG4gICAgfVxyXG5cclxuICAgIGlmICgkLmN1cnJlbnQpIHtcclxuICAgICAgICAkLmN1cnJlbnQudGV4dENvbnRlbnQgPSBgJHtkcmFmdC5lZGl0b3JMYW5ndWFnZSB8fCBERUZBVUxUX0xBTkdVQUdFfSAvICR7ZHJhZnQuYnVuZGxlTmFtZSB8fCAnbm8gYnVuZGxlJ31gO1xyXG4gICAgfVxyXG59XHJcblxyXG5mdW5jdGlvbiBjcmVhdGVMYW5ndWFnZVJvdygkOiBQYW5lbFNlbGVjdG9yLCBsYW5ndWFnZTogc3RyaW5nLCBpbmRleDogbnVtYmVyKTogSFRNTEVsZW1lbnQge1xyXG4gICAgY29uc3Qgcm93ID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnZGl2Jyk7XHJcbiAgICByb3cuY2xhc3NOYW1lID0gJ2xhbmd1YWdlLXJvdyc7XHJcblxyXG4gICAgY29uc3QgcmFkaW8gPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdpbnB1dCcpO1xyXG4gICAgcmFkaW8uY2xhc3NOYW1lID0gJ2xhbmd1YWdlLXJhZGlvJztcclxuICAgIHJhZGlvLnR5cGUgPSAncmFkaW8nO1xyXG4gICAgcmFkaW8ubmFtZSA9ICdlZGl0b3ItbGFuZ3VhZ2UnO1xyXG4gICAgcmFkaW8uY2hlY2tlZCA9IGRyYWZ0LmVkaXRvckxhbmd1YWdlID09PSBsYW5ndWFnZTtcclxuICAgIHJhZGlvLmFkZEV2ZW50TGlzdGVuZXIoJ2NoYW5nZScsICgpID0+IHtcclxuICAgICAgICBkcmFmdC5lZGl0b3JMYW5ndWFnZSA9IGRyYWZ0Lmxhbmd1YWdlc1tpbmRleF0gfHwgREVGQVVMVF9MQU5HVUFHRTtcclxuICAgICAgICByZW5kZXIoJCk7XHJcbiAgICAgICAgdm9pZCBzYXZlTm93KCQpO1xyXG4gICAgfSk7XHJcblxyXG4gICAgY29uc3QgaW5wdXQgPSBkb2N1bWVudC5jcmVhdGVFbGVtZW50KCdpbnB1dCcpO1xyXG4gICAgaW5wdXQuY2xhc3NOYW1lID0gJ2xhbmd1YWdlLWlucHV0JztcclxuICAgIGlucHV0LnZhbHVlID0gbGFuZ3VhZ2U7XHJcbiAgICBpbnB1dC5zcGVsbGNoZWNrID0gZmFsc2U7XHJcbiAgICBpbnB1dC5hZGRFdmVudExpc3RlbmVyKCdpbnB1dCcsICgpID0+IHtcclxuICAgICAgICBjb25zdCBvbGRMYW5ndWFnZSA9IGRyYWZ0Lmxhbmd1YWdlc1tpbmRleF07XHJcbiAgICAgICAgY29uc3QgbmV4dExhbmd1YWdlID0gaW5wdXQudmFsdWUudHJpbSgpO1xyXG4gICAgICAgIGRyYWZ0Lmxhbmd1YWdlc1tpbmRleF0gPSBuZXh0TGFuZ3VhZ2U7XHJcbiAgICAgICAgaWYgKGRyYWZ0LmVkaXRvckxhbmd1YWdlID09PSBvbGRMYW5ndWFnZSkge1xyXG4gICAgICAgICAgICBkcmFmdC5lZGl0b3JMYW5ndWFnZSA9IG5leHRMYW5ndWFnZTtcclxuICAgICAgICB9XHJcbiAgICB9KTtcclxuICAgIGlucHV0LmFkZEV2ZW50TGlzdGVuZXIoJ2JsdXInLCAoKSA9PiB7XHJcbiAgICAgICAgdm9pZCBzYXZlTm93KCQpO1xyXG4gICAgfSk7XHJcblxyXG4gICAgY29uc3QgcmVtb3ZlID0gZG9jdW1lbnQuY3JlYXRlRWxlbWVudCgnYnV0dG9uJyk7XHJcbiAgICByZW1vdmUuY2xhc3NOYW1lID0gJ2xhbmd1YWdlLWRlbGV0ZSc7XHJcbiAgICByZW1vdmUudGV4dENvbnRlbnQgPSAnLSc7XHJcbiAgICByZW1vdmUudGl0bGUgPSAnUmVtb3ZlIGxhbmd1YWdlJztcclxuICAgIHJlbW92ZS5kaXNhYmxlZCA9IGRyYWZ0Lmxhbmd1YWdlcy5sZW5ndGggPD0gMTtcclxuICAgIHJlbW92ZS5hZGRFdmVudExpc3RlbmVyKCdjbGljaycsICgpID0+IHtcclxuICAgICAgICBjb25zdCByZW1vdmVkID0gZHJhZnQubGFuZ3VhZ2VzW2luZGV4XTtcclxuICAgICAgICBkcmFmdC5sYW5ndWFnZXMuc3BsaWNlKGluZGV4LCAxKTtcclxuICAgICAgICBkcmFmdC5sYW5ndWFnZXMgPSBub3JtYWxpemVMYW5ndWFnZXMoZHJhZnQubGFuZ3VhZ2VzKTtcclxuICAgICAgICBpZiAoZHJhZnQuZWRpdG9yTGFuZ3VhZ2UgPT09IHJlbW92ZWQgfHwgIWRyYWZ0Lmxhbmd1YWdlcy5pbmNsdWRlcyhkcmFmdC5lZGl0b3JMYW5ndWFnZSkpIHtcclxuICAgICAgICAgICAgZHJhZnQuZWRpdG9yTGFuZ3VhZ2UgPSBkcmFmdC5sYW5ndWFnZXNbMF07XHJcbiAgICAgICAgfVxyXG4gICAgICAgIHJlbmRlcigkKTtcclxuICAgICAgICB2b2lkIHNhdmVOb3coJCk7XHJcbiAgICB9KTtcclxuXHJcbiAgICByb3cuYXBwZW5kQ2hpbGQocmFkaW8pO1xyXG4gICAgcm93LmFwcGVuZENoaWxkKGlucHV0KTtcclxuICAgIHJvdy5hcHBlbmRDaGlsZChyZW1vdmUpO1xyXG4gICAgcmV0dXJuIHJvdztcclxufVxyXG5cclxuYXN5bmMgZnVuY3Rpb24gc2F2ZU5vdygkOiBQYW5lbFNlbGVjdG9yKTogUHJvbWlzZTx2b2lkPiB7XHJcbiAgICBjb25zdCBsYW5ndWFnZXMgPSBub3JtYWxpemVMYW5ndWFnZXMoZHJhZnQubGFuZ3VhZ2VzKTtcclxuICAgIGRyYWZ0Lmxhbmd1YWdlcyA9IGxhbmd1YWdlcztcclxuICAgIGlmICghZHJhZnQuZWRpdG9yTGFuZ3VhZ2UgfHwgIWxhbmd1YWdlcy5pbmNsdWRlcyhkcmFmdC5lZGl0b3JMYW5ndWFnZSkpIHtcclxuICAgICAgICBkcmFmdC5lZGl0b3JMYW5ndWFnZSA9IGxhbmd1YWdlc1swXTtcclxuICAgIH1cclxuXHJcbiAgICBjb25zdCBzdGF0ZSA9IGF3YWl0IEVkaXRvci5NZXNzYWdlLnJlcXVlc3QoXHJcbiAgICAgICAgJ25leHVzLWZyYW1ld29yaycsXHJcbiAgICAgICAgJ3NldC1pMThuLWxhbmd1YWdlcycsXHJcbiAgICAgICAgbGFuZ3VhZ2VzLFxyXG4gICAgICAgIGRyYWZ0LmVkaXRvckxhbmd1YWdlLFxyXG4gICAgKSBhcyBJMThuUGFuZWxTdGF0ZTtcclxuICAgIHNldERyYWZ0RnJvbVN0YXRlKHN0YXRlKTtcclxuICAgIHJlbmRlcigkKTtcclxufVxyXG5cclxuZnVuY3Rpb24gbm9ybWFsaXplTGFuZ3VhZ2VzKGxhbmd1YWdlczogc3RyaW5nW10pOiBzdHJpbmdbXSB7XHJcbiAgICBjb25zdCB2YWx1ZXMgPSBsYW5ndWFnZXNcclxuICAgICAgICAubWFwKChsYW5ndWFnZSkgPT4gbGFuZ3VhZ2UudHJpbSgpKVxyXG4gICAgICAgIC5maWx0ZXIoQm9vbGVhbik7XHJcbiAgICBjb25zdCB1bmlxdWVWYWx1ZXMgPSB2YWx1ZXMuZmlsdGVyKChsYW5ndWFnZSwgaW5kZXgpID0+IHZhbHVlcy5pbmRleE9mKGxhbmd1YWdlKSA9PT0gaW5kZXgpO1xyXG4gICAgcmV0dXJuIHVuaXF1ZVZhbHVlcy5sZW5ndGggPiAwID8gdW5pcXVlVmFsdWVzIDogW0RFRkFVTFRfTEFOR1VBR0VdO1xyXG59XHJcblxyXG5mdW5jdGlvbiBuZXh0TGFuZ3VhZ2VOYW1lKCk6IHN0cmluZyB7XHJcbiAgICBsZXQgaW5kZXggPSAxO1xyXG4gICAgbGV0IHZhbHVlID0gYGxhbmdfJHtpbmRleH1gO1xyXG4gICAgd2hpbGUgKGRyYWZ0Lmxhbmd1YWdlcy5pbmNsdWRlcyh2YWx1ZSkpIHtcclxuICAgICAgICBpbmRleCsrO1xyXG4gICAgICAgIHZhbHVlID0gYGxhbmdfJHtpbmRleH1gO1xyXG4gICAgfVxyXG4gICAgcmV0dXJuIHZhbHVlO1xyXG59XHJcbiJdfQ==