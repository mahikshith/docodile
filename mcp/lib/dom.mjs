// The two browser XML classes the site's readers use, for Node. XML goes to
// xmldom (as in the site's own tests); web pages go to linkedom, which reads
// real-world HTML the way a browser does (unclosed <p>, <li>, entities).
// Parse problems are kept quiet: nothing may reach stdout, which is the protocol.
import { DOMParser as XmlParser, XMLSerializer as XmlSerializer } from '@xmldom/xmldom';
import { DOMParser as HtmlParser } from 'linkedom';

const quiet = { onError: (level, message) => { if (level === 'fatalError') throw new Error(message); } };

// A fragment ("<p>a</p><p>b</p>") gets the <html><body> a browser would add.
export function wrapHtml(text) {
  const source = String(text);
  if (/<body[\s>]/i.test(source)) return source;
  const head = /<head[\s>][\s\S]*?<\/head\s*>/i.exec(source)?.[0] || '';
  const title = head ? '' : /<title[\s>][\s\S]*?<\/title\s*>/i.exec(source)?.[0] || '';
  const body = source.replace(/<!doctype[^>]*>/gi, '').replace(/<\/?html\b[^>]*>/gi, '').replace(head || title || /$^/, '');
  return '<!DOCTYPE html><html>' + (head || '<head>' + title + '</head>') + '<body>' + body + '</body></html>';
}

export class DOMParser {
  parseFromString(text, type) {
    if (type === 'text/html') return new HtmlParser().parseFromString(wrapHtml(text), 'text/html');
    return new XmlParser(quiet).parseFromString(String(text), type);
  }
}

export class XMLSerializer {
  serializeToString(node) {
    // A linkedom node knows its own markup; xmldom nodes have no outerHTML.
    if (node && typeof node.outerHTML === 'string') return node.outerHTML;
    return new XmlSerializer().serializeToString(node);
  }
}
