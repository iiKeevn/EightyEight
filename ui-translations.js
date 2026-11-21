const fs = require('node:fs');
const path = require('node:path');

module.exports = function registerUiTranslations(app, getApiKey, getModel) {
  const languages = new Set(['en']);
  const pages = new Set(['index','booking','comfort','fleet','travel-to-cairo','cairo-map','advisor']);
  const cache = new Map();

  function getStrings(page) {
    const source = fs.readFileSync(path.join(__dirname, 'public', page + '.html'), 'utf8')
      .replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, '').replace(/<!--[\s\S]*?-->/g, '');
    const text = source.split(/<[^>]*>/);
    const scriptNames = [page === 'index' ? 'main' : page, 'trip', 'ui-components'];
    for (const name of scriptNames) {
      const filename = path.join(__dirname, 'public', 'js', name + '.js');
      if (!fs.existsSync(filename)) continue;
      const script = fs.readFileSync(filename, 'utf8');
      for (const match of script.matchAll(/\b(?:t|tr|text)\(\s*'([^'\r\n]+)'/g)) text.push(match[1]);
    }
    const attributes = [...source.matchAll(/\b(?:placeholder|aria-label|alt)="([^"]*)"/g)].map(match => match[1]);
    return [...new Set([...text, ...attributes].map(value => value
      .replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/\s+/g, ' ').trim())
      .filter(value => /[\u0600-\u06ff]/.test(value) && value.length <= 600))];
  }

  async function translate(page, lang, apiKey) {
    const strings = getStrings(page);
    const language = new Intl.DisplayNames('en', { type: 'language' }).of(lang);
    const models = [...new Set([getModel(), 'gemini-flash-latest', 'gemini-flash-lite-latest'].filter(Boolean))];
    for (const model of models) {
      try {
        const response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
          signal: AbortSignal.timeout(10000),
          body: JSON.stringify({
            systemInstruction: { parts: [{ text: `Translate the JSON array of public travel website interface strings into ${language}. Preserve the array length and order, placeholders, numbers, and brand name EIGHTY EIGHT. Text fragments may surround separately styled names. Return only the translated JSON string array.` }] },
            contents: [{ role: 'user', parts: [{ text: JSON.stringify(strings) }] }],
            generationConfig: { responseMimeType: 'application/json', temperature: 0 }
          })
        });
        if (!response.ok) continue;
        const result = await response.json();
        const translations = JSON.parse(result.candidates?.[0]?.content?.parts?.[0]?.text || 'null');
        if (!Array.isArray(translations) || translations.length !== strings.length || translations.some(value => typeof value !== 'string' || !value.trim())) continue;
        return Object.fromEntries(strings.map((key, index) => [key, translations[index].trim()]));
      } catch {}
    }
    throw new Error('Translation unavailable');
  }

  app.get('/api/ui-translations', async (req, res) => {
    const { lang, page } = req.query;
    if (!languages.has(lang) || !pages.has(page)) return res.sendStatus(400);
    const apiKey = getApiKey();
    if (!apiKey) return res.sendStatus(503);
    const key = lang + ':' + page;
    if (!cache.has(key)) {
      const pending = translate(page, lang, apiKey).catch(error => {
        cache.delete(key);
        throw error;
      });
      cache.set(key, pending);
    }
    try {
      const translations = await cache.get(key);
      res.set('Cache-Control', 'public, max-age=86400').json(translations);
    } catch {
      res.sendStatus(503);
    }
  });
};
