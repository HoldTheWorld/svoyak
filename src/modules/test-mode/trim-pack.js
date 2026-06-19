function clampTestLimit(limit) {
    return Math.min(5, Math.max(1, Math.round(limit)));
}
export function trimRegularThemes(themes, limit) {
    const n = clampTestLimit(limit);
    return themes.slice(0, n).map((theme) => ({
        ...theme,
        questions: theme.questions.slice(0, n),
    }));
}
export function trimFinalPack(pack, limit) {
    const n = clampTestLimit(limit);
    const themeNames = [...new Set(pack.final_round.map((e) => e.theme))].slice(0, n);
    const allowed = new Set(themeNames);
    return {
        ...pack,
        final_round: pack.final_round.filter((e) => allowed.has(e.theme)),
    };
}
