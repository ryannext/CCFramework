"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.methods = void 0;
exports.methods = {
    async refreshDesignResolution(resolution) {
        var _a, _b, _c, _d, _e, _f, _g, _h;
        if (!((_a = cce.Startup) === null || _a === void 0 ? void 0 : _a.changeDesignResolution) && !((_b = cce.Startup) === null || _b === void 0 ? void 0 : _b.initDesignResolution)) {
            throw new Error('cce.Startup design resolution methods are unavailable.');
        }
        (_d = (_c = cce.Startup) === null || _c === void 0 ? void 0 : _c.changeDesignResolution) === null || _d === void 0 ? void 0 : _d.call(_c, resolution.width, resolution.height);
        await ((_f = (_e = cce.Startup) === null || _e === void 0 ? void 0 : _e.initDesignResolution) === null || _f === void 0 ? void 0 : _f.call(_e));
        (_h = (_g = cce.Engine) === null || _g === void 0 ? void 0 : _g.repaintInEditMode) === null || _h === void 0 ? void 0 : _h.call(_g);
    },
    refreshI18nComponents(translations) {
        var _a, _b;
        const cocos = getCocosApi();
        const scene = cocos.director.getScene();
        if (!scene) {
            return;
        }
        refreshNodeI18nComponents(scene, translations, cocos);
        (_b = (_a = cce.Engine) === null || _a === void 0 ? void 0 : _a.repaintInEditMode) === null || _b === void 0 ? void 0 : _b.call(_a);
    },
    refreshI18nLabels(translations) {
        exports.methods.refreshI18nComponents(translations);
    },
};
function getCocosApi() {
    const globalCc = globalThis.cc;
    if (globalCc)
        return globalCc;
    if (typeof require === 'function')
        return require('cc');
    throw new Error('Cocos cc api is unavailable.');
}
function refreshNodeI18nComponents(node, translations, cocos) {
    var _a, _b;
    let count = 0;
    for (const comp of node.getComponents(cocos.Component)) {
        if (isI18nComponent(comp)) {
            (_a = comp.refreshEditorPreview) === null || _a === void 0 ? void 0 : _a.call(comp);
        }
        const key = readI18nKey(comp);
        if (!key)
            continue;
        const label = node.getComponent(cocos.Label);
        if (!label) {
            continue;
        }
        label.string = (_b = translations[key]) !== null && _b !== void 0 ? _b : key;
        count++;
    }
    for (const child of node.children) {
        count += refreshNodeI18nComponents(child, translations, cocos);
    }
    return count;
}
function isI18nComponent(comp) {
    var _a;
    const record = comp;
    const ctorName = (_a = comp.constructor) === null || _a === void 0 ? void 0 : _a.name;
    return ctorName === 'I18nLabel'
        || ctorName === 'I18nSprite'
        || 'refreshEditorPreview' in record
        || '_key' in record
        || '_relativePath' in record;
}
function readI18nKey(comp) {
    var _a;
    const record = comp;
    const ctorName = (_a = comp.constructor) === null || _a === void 0 ? void 0 : _a.name;
    if (ctorName !== 'I18nLabel' && !('_key' in record) && !('key' in record))
        return '';
    const key = typeof record.key === 'string' ? record.key : record._key;
    return typeof key === 'string' ? key : '';
}
//# sourceMappingURL=data:application/json;base64,eyJ2ZXJzaW9uIjozLCJmaWxlIjoiaW5kZXguanMiLCJzb3VyY2VSb290IjoiIiwic291cmNlcyI6WyIuLi8uLi9zb3VyY2Uvc2NlbmUvaW5kZXgudHMiXSwibmFtZXMiOltdLCJtYXBwaW5ncyI6Ijs7O0FBb0NhLFFBQUEsT0FBTyxHQUFHO0lBQ25CLEtBQUssQ0FBQyx1QkFBdUIsQ0FBQyxVQUE0Qjs7UUFDdEQsSUFBSSxDQUFDLENBQUEsTUFBQSxHQUFHLENBQUMsT0FBTywwQ0FBRSxzQkFBc0IsQ0FBQSxJQUFJLENBQUMsQ0FBQSxNQUFBLEdBQUcsQ0FBQyxPQUFPLDBDQUFFLG9CQUFvQixDQUFBLEVBQUUsQ0FBQztZQUM3RSxNQUFNLElBQUksS0FBSyxDQUFDLHdEQUF3RCxDQUFDLENBQUM7UUFDOUUsQ0FBQztRQUVELE1BQUEsTUFBQSxHQUFHLENBQUMsT0FBTywwQ0FBRSxzQkFBc0IsbURBQUcsVUFBVSxDQUFDLEtBQUssRUFBRSxVQUFVLENBQUMsTUFBTSxDQUFDLENBQUM7UUFDM0UsTUFBTSxDQUFBLE1BQUEsTUFBQSxHQUFHLENBQUMsT0FBTywwQ0FBRSxvQkFBb0Isa0RBQUksQ0FBQSxDQUFDO1FBQzVDLE1BQUEsTUFBQSxHQUFHLENBQUMsTUFBTSwwQ0FBRSxpQkFBaUIsa0RBQUksQ0FBQztJQUN0QyxDQUFDO0lBRUQscUJBQXFCLENBQUMsWUFBb0M7O1FBQ3RELE1BQU0sS0FBSyxHQUFHLFdBQVcsRUFBRSxDQUFDO1FBRTVCLE1BQU0sS0FBSyxHQUFHLEtBQUssQ0FBQyxRQUFRLENBQUMsUUFBUSxFQUFFLENBQUM7UUFDeEMsSUFBSSxDQUFDLEtBQUssRUFBRSxDQUFDO1lBQ1QsT0FBTztRQUNYLENBQUM7UUFFRCx5QkFBeUIsQ0FBQyxLQUFLLEVBQUUsWUFBWSxFQUFFLEtBQUssQ0FBQyxDQUFDO1FBQ3RELE1BQUEsTUFBQSxHQUFHLENBQUMsTUFBTSwwQ0FBRSxpQkFBaUIsa0RBQUksQ0FBQztJQUN0QyxDQUFDO0lBRUQsaUJBQWlCLENBQUMsWUFBb0M7UUFDbEQsZUFBTyxDQUFDLHFCQUFxQixDQUFDLFlBQVksQ0FBQyxDQUFDO0lBQ2hELENBQUM7Q0FDSixDQUFDO0FBRUYsU0FBUyxXQUFXO0lBQ2hCLE1BQU0sUUFBUSxHQUFJLFVBQWdDLENBQUMsRUFBRSxDQUFDO0lBQ3RELElBQUksUUFBUTtRQUFFLE9BQU8sUUFBUSxDQUFDO0lBRTlCLElBQUksT0FBTyxPQUFPLEtBQUssVUFBVTtRQUFFLE9BQU8sT0FBTyxDQUFDLElBQUksQ0FBQyxDQUFDO0lBRXhELE1BQU0sSUFBSSxLQUFLLENBQUMsOEJBQThCLENBQUMsQ0FBQztBQUNwRCxDQUFDO0FBRUQsU0FBUyx5QkFBeUIsQ0FBQyxJQUFlLEVBQUUsWUFBb0MsRUFBRSxLQUFlOztJQUNyRyxJQUFJLEtBQUssR0FBRyxDQUFDLENBQUM7SUFDZCxLQUFLLE1BQU0sSUFBSSxJQUFJLElBQUksQ0FBQyxhQUFhLENBQWlCLEtBQUssQ0FBQyxTQUFTLENBQUMsRUFBRSxDQUFDO1FBQ3JFLElBQUksZUFBZSxDQUFDLElBQUksQ0FBQyxFQUFFLENBQUM7WUFDeEIsTUFBQSxJQUFJLENBQUMsb0JBQW9CLG9EQUFJLENBQUM7UUFDbEMsQ0FBQztRQUVELE1BQU0sR0FBRyxHQUFHLFdBQVcsQ0FBQyxJQUFJLENBQUMsQ0FBQztRQUM5QixJQUFJLENBQUMsR0FBRztZQUFFLFNBQVM7UUFFbkIsTUFBTSxLQUFLLEdBQUcsSUFBSSxDQUFDLFlBQVksQ0FBcUIsS0FBSyxDQUFDLEtBQUssQ0FBQyxDQUFDO1FBQ2pFLElBQUksQ0FBQyxLQUFLLEVBQUUsQ0FBQztZQUNULFNBQVM7UUFDYixDQUFDO1FBRUQsS0FBSyxDQUFDLE1BQU0sR0FBRyxNQUFBLFlBQVksQ0FBQyxHQUFHLENBQUMsbUNBQUksR0FBRyxDQUFDO1FBQ3hDLEtBQUssRUFBRSxDQUFDO0lBQ1osQ0FBQztJQUVELEtBQUssTUFBTSxLQUFLLElBQUksSUFBSSxDQUFDLFFBQVEsRUFBRSxDQUFDO1FBQ2hDLEtBQUssSUFBSSx5QkFBeUIsQ0FBQyxLQUFLLEVBQUUsWUFBWSxFQUFFLEtBQUssQ0FBQyxDQUFDO0lBQ25FLENBQUM7SUFFRCxPQUFPLEtBQUssQ0FBQztBQUNqQixDQUFDO0FBRUQsU0FBUyxlQUFlLENBQUMsSUFBb0I7O0lBQ3pDLE1BQU0sTUFBTSxHQUFHLElBQTBDLENBQUM7SUFDMUQsTUFBTSxRQUFRLEdBQUcsTUFBQSxJQUFJLENBQUMsV0FBVywwQ0FBRSxJQUFJLENBQUM7SUFDeEMsT0FBTyxRQUFRLEtBQUssV0FBVztXQUN4QixRQUFRLEtBQUssWUFBWTtXQUN6QixzQkFBc0IsSUFBSSxNQUFNO1dBQ2hDLE1BQU0sSUFBSSxNQUFNO1dBQ2hCLGVBQWUsSUFBSSxNQUFNLENBQUM7QUFDckMsQ0FBQztBQUVELFNBQVMsV0FBVyxDQUFDLElBQW9COztJQUNyQyxNQUFNLE1BQU0sR0FBRyxJQUEwQyxDQUFDO0lBQzFELE1BQU0sUUFBUSxHQUFHLE1BQUEsSUFBSSxDQUFDLFdBQVcsMENBQUUsSUFBSSxDQUFDO0lBQ3hDLElBQUksUUFBUSxLQUFLLFdBQVcsSUFBSSxDQUFDLENBQUMsTUFBTSxJQUFJLE1BQU0sQ0FBQyxJQUFJLENBQUMsQ0FBQyxLQUFLLElBQUksTUFBTSxDQUFDO1FBQUUsT0FBTyxFQUFFLENBQUM7SUFFckYsTUFBTSxHQUFHLEdBQUcsT0FBTyxNQUFNLENBQUMsR0FBRyxLQUFLLFFBQVEsQ0FBQyxDQUFDLENBQUMsTUFBTSxDQUFDLEdBQUcsQ0FBQyxDQUFDLENBQUMsTUFBTSxDQUFDLElBQUksQ0FBQztJQUN0RSxPQUFPLE9BQU8sR0FBRyxLQUFLLFFBQVEsQ0FBQyxDQUFDLENBQUMsR0FBRyxDQUFDLENBQUMsQ0FBQyxFQUFFLENBQUM7QUFDOUMsQ0FBQyIsInNvdXJjZXNDb250ZW50IjpbInR5cGUgRGVzaWduUmVzb2x1dGlvbiA9IHtcclxuICAgIHdpZHRoOiBudW1iZXI7XHJcbiAgICBoZWlnaHQ6IG51bWJlcjtcclxufTtcclxuXHJcbnR5cGUgU2NlbmVOb2RlID0ge1xyXG4gICAgY2hpbGRyZW46IFNjZW5lTm9kZVtdO1xyXG4gICAgZ2V0Q29tcG9uZW50PFQgPSB1bmtub3duPih0eXBlOiB1bmtub3duKTogVCB8IG51bGw7XHJcbiAgICBnZXRDb21wb25lbnRzPFQgPSB1bmtub3duPih0eXBlOiB1bmtub3duKTogVFtdO1xyXG59O1xyXG5cclxudHlwZSBTY2VuZUNvbXBvbmVudCA9IHtcclxuICAgIGNvbnN0cnVjdG9yPzogeyBuYW1lPzogc3RyaW5nIH07XHJcbiAgICByZWZyZXNoRWRpdG9yUHJldmlldz86ICgpID0+IHZvaWQ7XHJcbn07XHJcblxyXG50eXBlIENvY29zQXBpID0ge1xyXG4gICAgQ29tcG9uZW50OiB1bmtub3duO1xyXG4gICAgTGFiZWw6IHVua25vd247XHJcbiAgICBkaXJlY3Rvcjoge1xyXG4gICAgICAgIGdldFNjZW5lKCk6IFNjZW5lTm9kZSB8IG51bGw7XHJcbiAgICB9O1xyXG59O1xyXG5cclxuZGVjbGFyZSBjb25zdCBjY2U6IHtcclxuICAgIFN0YXJ0dXA/OiB7XHJcbiAgICAgICAgaW5pdERlc2lnblJlc29sdXRpb24/OiAoKSA9PiBQcm9taXNlPHZvaWQ+O1xyXG4gICAgICAgIGNoYW5nZURlc2lnblJlc29sdXRpb24/OiAod2lkdGg6IG51bWJlciwgaGVpZ2h0OiBudW1iZXIpID0+IHZvaWQ7XHJcbiAgICB9O1xyXG4gICAgRW5naW5lPzoge1xyXG4gICAgICAgIHJlcGFpbnRJbkVkaXRNb2RlPzogKCkgPT4gdm9pZDtcclxuICAgIH07XHJcbn07XHJcblxyXG5kZWNsYXJlIGNvbnN0IHJlcXVpcmU6ICgobmFtZTogc3RyaW5nKSA9PiBDb2Nvc0FwaSkgfCB1bmRlZmluZWQ7XHJcblxyXG5leHBvcnQgY29uc3QgbWV0aG9kcyA9IHtcclxuICAgIGFzeW5jIHJlZnJlc2hEZXNpZ25SZXNvbHV0aW9uKHJlc29sdXRpb246IERlc2lnblJlc29sdXRpb24pOiBQcm9taXNlPHZvaWQ+IHtcclxuICAgICAgICBpZiAoIWNjZS5TdGFydHVwPy5jaGFuZ2VEZXNpZ25SZXNvbHV0aW9uICYmICFjY2UuU3RhcnR1cD8uaW5pdERlc2lnblJlc29sdXRpb24pIHtcclxuICAgICAgICAgICAgdGhyb3cgbmV3IEVycm9yKCdjY2UuU3RhcnR1cCBkZXNpZ24gcmVzb2x1dGlvbiBtZXRob2RzIGFyZSB1bmF2YWlsYWJsZS4nKTtcclxuICAgICAgICB9XHJcblxyXG4gICAgICAgIGNjZS5TdGFydHVwPy5jaGFuZ2VEZXNpZ25SZXNvbHV0aW9uPy4ocmVzb2x1dGlvbi53aWR0aCwgcmVzb2x1dGlvbi5oZWlnaHQpO1xyXG4gICAgICAgIGF3YWl0IGNjZS5TdGFydHVwPy5pbml0RGVzaWduUmVzb2x1dGlvbj8uKCk7XHJcbiAgICAgICAgY2NlLkVuZ2luZT8ucmVwYWludEluRWRpdE1vZGU/LigpO1xyXG4gICAgfSxcclxuXHJcbiAgICByZWZyZXNoSTE4bkNvbXBvbmVudHModHJhbnNsYXRpb25zOiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmc+KTogdm9pZCB7XHJcbiAgICAgICAgY29uc3QgY29jb3MgPSBnZXRDb2Nvc0FwaSgpO1xyXG5cclxuICAgICAgICBjb25zdCBzY2VuZSA9IGNvY29zLmRpcmVjdG9yLmdldFNjZW5lKCk7XHJcbiAgICAgICAgaWYgKCFzY2VuZSkge1xyXG4gICAgICAgICAgICByZXR1cm47XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICByZWZyZXNoTm9kZUkxOG5Db21wb25lbnRzKHNjZW5lLCB0cmFuc2xhdGlvbnMsIGNvY29zKTtcclxuICAgICAgICBjY2UuRW5naW5lPy5yZXBhaW50SW5FZGl0TW9kZT8uKCk7XHJcbiAgICB9LFxyXG5cclxuICAgIHJlZnJlc2hJMThuTGFiZWxzKHRyYW5zbGF0aW9uczogUmVjb3JkPHN0cmluZywgc3RyaW5nPik6IHZvaWQge1xyXG4gICAgICAgIG1ldGhvZHMucmVmcmVzaEkxOG5Db21wb25lbnRzKHRyYW5zbGF0aW9ucyk7XHJcbiAgICB9LFxyXG59O1xyXG5cclxuZnVuY3Rpb24gZ2V0Q29jb3NBcGkoKTogQ29jb3NBcGkge1xyXG4gICAgY29uc3QgZ2xvYmFsQ2MgPSAoZ2xvYmFsVGhpcyBhcyB7IGNjPzogQ29jb3NBcGkgfSkuY2M7XHJcbiAgICBpZiAoZ2xvYmFsQ2MpIHJldHVybiBnbG9iYWxDYztcclxuXHJcbiAgICBpZiAodHlwZW9mIHJlcXVpcmUgPT09ICdmdW5jdGlvbicpIHJldHVybiByZXF1aXJlKCdjYycpO1xyXG5cclxuICAgIHRocm93IG5ldyBFcnJvcignQ29jb3MgY2MgYXBpIGlzIHVuYXZhaWxhYmxlLicpO1xyXG59XHJcblxyXG5mdW5jdGlvbiByZWZyZXNoTm9kZUkxOG5Db21wb25lbnRzKG5vZGU6IFNjZW5lTm9kZSwgdHJhbnNsYXRpb25zOiBSZWNvcmQ8c3RyaW5nLCBzdHJpbmc+LCBjb2NvczogQ29jb3NBcGkpOiBudW1iZXIge1xyXG4gICAgbGV0IGNvdW50ID0gMDtcclxuICAgIGZvciAoY29uc3QgY29tcCBvZiBub2RlLmdldENvbXBvbmVudHM8U2NlbmVDb21wb25lbnQ+KGNvY29zLkNvbXBvbmVudCkpIHtcclxuICAgICAgICBpZiAoaXNJMThuQ29tcG9uZW50KGNvbXApKSB7XHJcbiAgICAgICAgICAgIGNvbXAucmVmcmVzaEVkaXRvclByZXZpZXc/LigpO1xyXG4gICAgICAgIH1cclxuXHJcbiAgICAgICAgY29uc3Qga2V5ID0gcmVhZEkxOG5LZXkoY29tcCk7XHJcbiAgICAgICAgaWYgKCFrZXkpIGNvbnRpbnVlO1xyXG5cclxuICAgICAgICBjb25zdCBsYWJlbCA9IG5vZGUuZ2V0Q29tcG9uZW50PHsgc3RyaW5nOiBzdHJpbmcgfT4oY29jb3MuTGFiZWwpO1xyXG4gICAgICAgIGlmICghbGFiZWwpIHtcclxuICAgICAgICAgICAgY29udGludWU7XHJcbiAgICAgICAgfVxyXG5cclxuICAgICAgICBsYWJlbC5zdHJpbmcgPSB0cmFuc2xhdGlvbnNba2V5XSA/PyBrZXk7XHJcbiAgICAgICAgY291bnQrKztcclxuICAgIH1cclxuXHJcbiAgICBmb3IgKGNvbnN0IGNoaWxkIG9mIG5vZGUuY2hpbGRyZW4pIHtcclxuICAgICAgICBjb3VudCArPSByZWZyZXNoTm9kZUkxOG5Db21wb25lbnRzKGNoaWxkLCB0cmFuc2xhdGlvbnMsIGNvY29zKTtcclxuICAgIH1cclxuXHJcbiAgICByZXR1cm4gY291bnQ7XHJcbn1cclxuXHJcbmZ1bmN0aW9uIGlzSTE4bkNvbXBvbmVudChjb21wOiBTY2VuZUNvbXBvbmVudCk6IGJvb2xlYW4ge1xyXG4gICAgY29uc3QgcmVjb3JkID0gY29tcCBhcyB1bmtub3duIGFzIFJlY29yZDxzdHJpbmcsIHVua25vd24+O1xyXG4gICAgY29uc3QgY3Rvck5hbWUgPSBjb21wLmNvbnN0cnVjdG9yPy5uYW1lO1xyXG4gICAgcmV0dXJuIGN0b3JOYW1lID09PSAnSTE4bkxhYmVsJ1xyXG4gICAgICAgIHx8IGN0b3JOYW1lID09PSAnSTE4blNwcml0ZSdcclxuICAgICAgICB8fCAncmVmcmVzaEVkaXRvclByZXZpZXcnIGluIHJlY29yZFxyXG4gICAgICAgIHx8ICdfa2V5JyBpbiByZWNvcmRcclxuICAgICAgICB8fCAnX3JlbGF0aXZlUGF0aCcgaW4gcmVjb3JkO1xyXG59XHJcblxyXG5mdW5jdGlvbiByZWFkSTE4bktleShjb21wOiBTY2VuZUNvbXBvbmVudCk6IHN0cmluZyB7XHJcbiAgICBjb25zdCByZWNvcmQgPSBjb21wIGFzIHVua25vd24gYXMgUmVjb3JkPHN0cmluZywgdW5rbm93bj47XHJcbiAgICBjb25zdCBjdG9yTmFtZSA9IGNvbXAuY29uc3RydWN0b3I/Lm5hbWU7XHJcbiAgICBpZiAoY3Rvck5hbWUgIT09ICdJMThuTGFiZWwnICYmICEoJ19rZXknIGluIHJlY29yZCkgJiYgISgna2V5JyBpbiByZWNvcmQpKSByZXR1cm4gJyc7XHJcblxyXG4gICAgY29uc3Qga2V5ID0gdHlwZW9mIHJlY29yZC5rZXkgPT09ICdzdHJpbmcnID8gcmVjb3JkLmtleSA6IHJlY29yZC5fa2V5O1xyXG4gICAgcmV0dXJuIHR5cGVvZiBrZXkgPT09ICdzdHJpbmcnID8ga2V5IDogJyc7XHJcbn1cclxuIl19