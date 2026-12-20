// The Android app's tools: five tabs, each a list of card titles from the
// site's catalog (catalog.js). This is the one place to add or move a tool in
// the app. A title that matches no card is a mistake: scripts/check-app.mjs fails.
import { allCards } from './catalog.js';

export const TABS = [
  { id: 'scan', label: 'Scan', icon: 'scan', heading: 'Scan', lede: 'Paper to PDF, and the text off a photo.',
    titles: ['Scan pages with your phone', 'Read text from scans', 'Images to PDF', 'Straighten crooked scans', 'Make a QR code', 'Read a QR code'] },
  { id: 'pdf', label: 'PDF', icon: 'file', heading: 'PDF', lede: 'Edit, sign, join and shrink PDFs.',
    titles: ['PDF editor', 'Sign a PDF', 'Fill in a PDF form', 'Merge PDFs', 'Split a PDF', 'Reorder and rotate pages', 'Compress a PDF', 'Add a password', 'Remove a password', 'Black out private info', 'Add page numbers', 'Add a watermark', 'PDF to images', 'Metadata wiper'] },
  { id: 'convert', label: 'Convert', icon: 'swap', heading: 'Convert', lede: 'Word, Excel, PowerPoint, PDF and images, into each other.',
    titles: ['Word to PDF', 'Excel to PDF', 'PowerPoint to PDF', 'PDF to Word', 'PDF to Excel', 'Convert any file', 'Convert images', 'WebP to JPG'] },
  { id: 'images', label: 'Images', icon: 'image', heading: 'Images', lede: 'Shrink, resize, crop and clean up photos.',
    titles: ['Compress images', 'Resize images', 'Crop images', 'Blur or hide part of a photo', 'Convert images', 'Metadata wiper'] },
  { id: 'invoices', label: 'Invoices', icon: 'invoice', heading: 'Invoices', lede: 'Make invoices, quotes and receipts, or read them into a sheet.',
    titles: ['Invoice maker', 'Quote maker', 'Receipt maker', 'Invoices to Excel'] },
];

// The tab the app opens on, and where the logo goes.
export const HOME_TAB = 'pdf';
export const WEBSITE = 'https://mahikshith.github.io/docodile/';
export const tabHash = (id) => '#app-' + id;

// Each tab with its cards, in the order above. `missing` lists titles with no card.
export function tabCards() {
  const cards = allCards();
  return TABS.map((tab) => {
    const found = tab.titles.map((title) => cards.find((card) => card.title === title));
    return { ...tab, cards: found.filter(Boolean), missing: tab.titles.filter((_, i) => !found[i]) };
  });
}

// Addresses and tool ids the app links to. Every "#convert?from=…" route counts,
// because "Convert any file" is in the app and a route is that page with a preset.
export function appScope() {
  const tabs = tabCards();
  const hrefs = new Set(tabs.flatMap((tab) => tab.cards.map((card) => card.href)));
  const toolIds = new Set(tabs.flatMap((tab) => tab.cards.map((card) => card.toolId).filter(Boolean)));
  const inApp = (href) => hrefs.has(href) || href.split('?')[0] === '#convert' || toolIds.has(href.replace(/^#/, '').split('?')[0]);
  // A one-click job on the "What do you want to do?" list: a tool in the app,
  // a conversion (the converter), or wiping hidden info (the Metadata wiper).
  const keepJob = (job) => job.tool ? toolIds.has(job.tool) : !!(job.to || job.convert || job.wipe);
  return { tabs, hrefs, toolIds, inApp, keepJob };
}
