// node gen-lang.mjs <setDir>
// Makes the language set: one short letter in each language the site reads,
// drawn by Chromium in a serif and a sans face, each as a clean picture and
// as a "photo" (tilted, unevenly lit, softened, saved as a lossy JPEG).
// Writes truth.json beside them, in the shape bench.mjs reads. Score with
//   node bench.mjs <dist> <setDir> out.json '{"lang":"deu"}' deu-
// and with '{"lang":"eng"}' on the same pictures to see what the language buys.
// Playwright is taken from PLAYWRIGHT (default /opt/node-tools/node_modules/playwright/index.mjs).
const { chromium } = await import(process.env.PLAYWRIGHT || '/opt/node-tools/node_modules/playwright/index.mjs');
import fs from 'node:fs'; import path from 'node:path';
const [out] = process.argv.slice(2);
fs.mkdirSync(out, { recursive: true });

const TEXTS = {
  eng: ['Notice of meeting', 'Dear neighbours, the yearly meeting of the residents takes place on 14 March 2027 at 7.30 pm in the hall on Queen Street.', 'We will talk about the roof repair, which costs £18,450.00, and about the new rules for the bicycle shed.', 'Please bring this letter with you. If you cannot come, give your vote to a neighbour in writing before 10 March.', 'Kind regards, the committee'],
  deu: ['Einladung zur Versammlung', 'Liebe Nachbarinnen und Nachbarn, die jährliche Versammlung der Eigentümer findet am 14. März 2027 um 19.30 Uhr im Saal an der Königstraße statt.', 'Wir sprechen über die Reparatur des Daches, die 18.450,00 € kostet, und über die neuen Regeln für den Fahrradschuppen. Außerdem wählen wir für zwei Jahre einen größeren Beirat.', 'Bitte bringen Sie dieses Schreiben mit. Wer nicht kommen kann, überträgt seine Stimme schriftlich bis zum 10. März einer Nachbarin oder einem Nachbarn.', 'Mit freundlichen Grüßen, der Beirat'],
  fra: ['Convocation à l’assemblée', 'Chers voisins, l’assemblée générale des copropriétaires aura lieu le 14 mars 2027 à 19 h 30 dans la salle de la rue de la Reine.', 'Nous parlerons de la réparation du toit, qui coûte 18 450,00 €, et du nouveau règlement de l’abri à vélos. Nous élirons aussi le conseil pour deux années.', 'Merci d’apporter cette lettre. Si vous êtes empêché, donnez votre pouvoir par écrit à un voisin avant le 10 mars, où qu’il habite dans l’immeuble.', 'Bien cordialement, le conseil syndical'],
  spa: ['Convocatoria de la junta', 'Estimados vecinos: la junta anual de propietarios se celebrará el 14 de marzo de 2027 a las 19.30 h en el salón de la calle de la Reina.', 'Hablaremos de la reparación del tejado, que cuesta 18.450,00 €, y de las nuevas normas del cobertizo para bicicletas. También elegiremos al presidente para los próximos dos años.', '¿No puede venir? Entregue su voto por escrito a un vecino antes del 10 de marzo. Por favor, traiga esta carta el día de la reunión.', 'Un saludo cordial, la comisión'],
  ita: ['Convocazione dell’assemblea', 'Gentili condomini, l’assemblea annuale dei proprietari si terrà il 14 marzo 2027 alle ore 19.30 nella sala di via della Regina.', 'Parleremo della riparazione del tetto, che costa 18.450,00 €, e delle nuove regole per il deposito delle biciclette. Si voterà anche il consiglio, che resterà in carica più di due anni.', 'Chi non può venire affidi per iscritto il proprio voto a un vicino entro il 10 marzo. Portate con voi questa lettera, perché servirà all’ingresso.', 'Cordiali saluti, il consiglio'],
  por: ['Convocatória da assembleia', 'Caros vizinhos, a assembleia anual dos condóminos realiza-se no dia 14 de março de 2027, às 19h30, no salão da Rua da Rainha.', 'Vamos falar da reparação do telhado, que custa 18.450,00 €, e das novas regras do abrigo das bicicletas. Haverá também eleição da administração para os próximos dois anos.', 'Quem não puder vir deve entregar o seu voto por escrito a um vizinho até 10 de março. Não se esqueça de trazer esta carta consigo.', 'Com os melhores cumprimentos, a administração'],
  nld: ['Uitnodiging voor de vergadering', 'Beste buren, de jaarlijkse vergadering van de eigenaren is op 14 maart 2027 om 19.30 uur in de zaal aan de Koninginnestraat.', 'We praten over de reparatie van het dak, die € 18.450,00 kost, en over de nieuwe regels voor de fietsenstalling. Ook kiezen we een bestuur voor de komende twee jaar; ideeën zijn welkom.', 'Neem deze brief mee. Kunt u niet komen, geef dan vóór 10 maart schriftelijk uw stem aan een van de buren.', 'Met vriendelijke groet, het bestuur'],
};

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 620, height: 500 }, deviceScaleFactor: 2.5 });
const truth = {};
for (const [lang, lines] of Object.entries(TEXTS)) {
  for (const [face, family] of [['serif', 'Liberation Serif'], ['sans', 'Liberation Sans']]) {
    // The page is built with DOM calls; nothing from the texts is parsed as markup.
    await page.setContent('<!doctype html><meta charset="utf-8"><body></body>');
    await page.evaluate(({ lines, family }) => {
      const body = document.body;
      Object.assign(body.style, { margin: '0', padding: '44px 52px', background: '#ffffff', color: '#111111', fontFamily: family, fontSize: '13px', lineHeight: '1.45', width: '516px' });
      lines.forEach((text, k) => { const p = document.createElement(k ? 'p' : 'h1'); p.textContent = text; if (!k) Object.assign(p.style, { fontSize: '21px', margin: '0 0 18px' }); else p.style.margin = '0 0 11px'; body.append(p); });
    }, { lines, family });
    const clean = await page.screenshot({ fullPage: true, type: 'png' });
    const name = lang + '-' + face;
    fs.writeFileSync(path.join(out, name + '-clean.png'), clean);
    // The same picture as a careless phone photo.
    const photo = await page.evaluate(async (b64) => {
      const img = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
      const scale = 0.62, w = Math.round(img.width * scale), h = Math.round(img.height * scale);
      const c = new OffscreenCanvas(w + 120, h + 120), g = c.getContext('2d');
      g.fillStyle = '#6b5b4a'; g.fillRect(0, 0, c.width, c.height);
      g.translate(c.width / 2, c.height / 2); g.rotate(3.2 * Math.PI / 180); g.filter = 'blur(0.7px)';
      g.drawImage(img, -w / 2, -h / 2, w, h); g.setTransform(1, 0, 0, 1, 0, 0); g.filter = 'none';
      const shade = g.createLinearGradient(0, 0, c.width, c.height);
      shade.addColorStop(0, 'rgba(0,0,0,0)'); shade.addColorStop(1, 'rgba(0,0,0,0.42)');
      g.fillStyle = shade; g.fillRect(0, 0, c.width, c.height);
      const blob = await c.convertToBlob({ type: 'image/jpeg', quality: 0.55 });
      const bytes = new Uint8Array(await blob.arrayBuffer()); let text = '';
      for (let k = 0; k < bytes.length; k += 8192) text += String.fromCharCode(...bytes.subarray(k, k + 8192));
      return btoa(text);
    }, clean.toString('base64'));
    fs.writeFileSync(path.join(out, name + '-photo.jpg'), Buffer.from(photo, 'base64'));
    truth[name + '-clean.png'] = lines; truth[name + '-photo.jpg'] = lines;
  }
}
fs.writeFileSync(path.join(out, 'truth.json'), JSON.stringify(truth, null, 1));
await browser.close();
console.log('wrote', Object.keys(truth).length, 'pictures to', out);
