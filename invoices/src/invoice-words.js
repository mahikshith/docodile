// The words an invoice prints, in the seven languages the app also reads. A
// person's own wording (settings.labels) always wins over these.

export const LANGUAGES = [['en', 'English'], ['de', 'Deutsch'], ['fr', 'Français'], ['es', 'Español'], ['it', 'Italiano'], ['pt', 'Português'], ['nl', 'Nederlands']];

// Keys are those of LABELS in invoice-model.js; English is there.
export const LABEL_WORDS = {
  de: { from: 'Von', to: 'Rechnung an', shipTo: 'Lieferadresse', number: 'Nr.', date: 'Datum', due: 'Fällig am', po: 'Bestellnummer', terms: 'Zahlungsziel', item: 'Beschreibung', qty: 'Menge', unit: 'Einheit', rate: 'Preis', discount: 'Rabatt', tax: 'MwSt.', amount: 'Betrag', subtotal: 'Zwischensumme', shipping: 'Versand', total: 'Gesamtbetrag', paid: 'Bezahlt', balance: 'Offener Betrag', notes: 'Hinweise', payment: 'Zahlungsdaten', termsText: 'Bedingungen', taxId: 'USt-IdNr.', page: 'Seite', inclusive: 'Preise inklusive Steuer', reverse: 'Steuerschuldnerschaft des Leistungsempfängers' },
  fr: { from: 'De', to: 'Facturé à', shipTo: 'Livré à', number: 'N°', date: 'Date', due: 'Échéance', po: 'Bon de commande', terms: 'Conditions', item: 'Description', qty: 'Qté', unit: 'Unité', rate: 'Prix unitaire', discount: 'Remise', tax: 'TVA', amount: 'Montant', subtotal: 'Sous-total', shipping: 'Livraison', total: 'Total', paid: 'Payé', balance: 'Reste à payer', notes: 'Remarques', payment: 'Règlement', termsText: 'Conditions de paiement', taxId: 'N° TVA', page: 'Page', inclusive: 'Prix toutes taxes comprises', reverse: 'Autoliquidation' },
  es: { from: 'De', to: 'Facturar a', shipTo: 'Enviar a', number: 'N.º', date: 'Fecha', due: 'Vencimiento', po: 'N.º de pedido', terms: 'Condiciones', item: 'Descripción', qty: 'Cant.', unit: 'Unidad', rate: 'Precio', discount: 'Descuento', tax: 'IVA', amount: 'Importe', subtotal: 'Subtotal', shipping: 'Envío', total: 'Total', paid: 'Pagado', balance: 'Saldo pendiente', notes: 'Notas', payment: 'Datos de pago', termsText: 'Condiciones de pago', taxId: 'NIF', page: 'Página', inclusive: 'Impuestos incluidos', reverse: 'Inversión del sujeto pasivo' },
  it: { from: 'Da', to: 'Fatturare a', shipTo: 'Spedire a', number: 'N.', date: 'Data', due: 'Scadenza', po: 'N. ordine', terms: 'Condizioni', item: 'Descrizione', qty: 'Q.tà', unit: 'Unità', rate: 'Prezzo', discount: 'Sconto', tax: 'IVA', amount: 'Importo', subtotal: 'Subtotale', shipping: 'Spedizione', total: 'Totale', paid: 'Pagato', balance: 'Saldo dovuto', notes: 'Note', payment: 'Dati per il pagamento', termsText: 'Condizioni di pagamento', taxId: 'P. IVA', page: 'Pagina', inclusive: 'Prezzi IVA inclusa', reverse: 'Inversione contabile' },
  pt: { from: 'De', to: 'Faturar a', shipTo: 'Enviar para', number: 'N.º', date: 'Data', due: 'Vencimento', po: 'N.º da encomenda', terms: 'Condições', item: 'Descrição', qty: 'Qtd.', unit: 'Unidade', rate: 'Preço', discount: 'Desconto', tax: 'IVA', amount: 'Valor', subtotal: 'Subtotal', shipping: 'Envio', total: 'Total', paid: 'Pago', balance: 'Valor em dívida', notes: 'Notas', payment: 'Dados de pagamento', termsText: 'Condições de pagamento', taxId: 'NIF', page: 'Página', inclusive: 'Impostos incluídos', reverse: 'IVA – autoliquidação' },
  nl: { from: 'Van', to: 'Factuur aan', shipTo: 'Afleveradres', number: 'Nr.', date: 'Datum', due: 'Vervaldatum', po: 'Bestelnummer', terms: 'Betaaltermijn', item: 'Omschrijving', qty: 'Aantal', unit: 'Eenheid', rate: 'Prijs', discount: 'Korting', tax: 'Btw', amount: 'Bedrag', subtotal: 'Subtotaal', shipping: 'Verzending', total: 'Totaal', paid: 'Betaald', balance: 'Openstaand bedrag', notes: 'Opmerkingen', payment: 'Betaalgegevens', termsText: 'Voorwaarden', taxId: 'Btw-nummer', page: 'Pagina', inclusive: 'Prijzen inclusief btw', reverse: 'Btw verlegd' },
};

export const KIND_WORDS = {
  de: { invoice: 'Rechnung', quote: 'Angebot', estimate: 'Kostenvoranschlag', proforma: 'Proforma-Rechnung', receipt: 'Quittung', credit: 'Gutschrift', order: 'Bestellung', delivery: 'Lieferschein', statement: 'Kontoauszug' },
  fr: { invoice: 'Facture', quote: 'Devis', estimate: 'Estimation', proforma: 'Facture pro forma', receipt: 'Reçu', credit: 'Avoir', order: 'Bon de commande', delivery: 'Bon de livraison', statement: 'Relevé de compte' },
  es: { invoice: 'Factura', quote: 'Presupuesto', estimate: 'Estimación', proforma: 'Factura proforma', receipt: 'Recibo', credit: 'Factura rectificativa', order: 'Orden de compra', delivery: 'Albarán', statement: 'Estado de cuenta' },
  it: { invoice: 'Fattura', quote: 'Preventivo', estimate: 'Stima', proforma: 'Fattura proforma', receipt: 'Ricevuta', credit: 'Nota di credito', order: 'Ordine di acquisto', delivery: 'Documento di trasporto', statement: 'Estratto conto' },
  pt: { invoice: 'Fatura', quote: 'Orçamento', estimate: 'Estimativa', proforma: 'Fatura pró-forma', receipt: 'Recibo', credit: 'Nota de crédito', order: 'Nota de encomenda', delivery: 'Guia de remessa', statement: 'Extrato de conta' },
  nl: { invoice: 'Factuur', quote: 'Offerte', estimate: 'Raming', proforma: 'Pro-formafactuur', receipt: 'Kwitantie', credit: 'Creditnota', order: 'Inkooporder', delivery: 'Pakbon', statement: 'Rekeningoverzicht' },
};

export const MONTH_WORDS = {
  de: ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni', 'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'],
  fr: ['janvier', 'février', 'mars', 'avril', 'mai', 'juin', 'juillet', 'août', 'septembre', 'octobre', 'novembre', 'décembre'],
  es: ['enero', 'febrero', 'marzo', 'abril', 'mayo', 'junio', 'julio', 'agosto', 'septiembre', 'octubre', 'noviembre', 'diciembre'],
  it: ['gennaio', 'febbraio', 'marzo', 'aprile', 'maggio', 'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'novembre', 'dicembre'],
  pt: ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'],
  nl: ['januari', 'februari', 'maart', 'april', 'mei', 'juni', 'juli', 'augustus', 'september', 'oktober', 'november', 'december'],
};

// Small words the page prints that a person can't rename one by one.
export const PAGE_WORDS = {
  en: { rounding: 'Rounding', signature: 'Signature', included: 'included', scanBank: 'Scan to pay with your banking app', scanUpi: 'Scan to pay with any UPI app', scanLink: 'Scan to pay online', payOnline: 'Pay online', paidStamp: 'PAID', receipt: 'Due on receipt', eom: 'End of month', net: 'Net {n}', amountDue: 'Amount due' },
  de: { rounding: 'Rundung', signature: 'Unterschrift', included: 'enthalten', scanBank: 'Mit der Banking-App scannen und zahlen', scanUpi: 'Mit einer UPI-App scannen und zahlen', scanLink: 'Scannen und online zahlen', payOnline: 'Online zahlen', paidStamp: 'BEZAHLT', receipt: 'Sofort fällig', eom: 'Monatsende', net: '{n} Tage netto', amountDue: 'Zu zahlen' },
  fr: { rounding: 'Arrondi', signature: 'Signature', included: 'incluse', scanBank: 'Scannez avec votre appli bancaire pour payer', scanUpi: 'Scannez avec une appli UPI pour payer', scanLink: 'Scannez pour payer en ligne', payOnline: 'Payer en ligne', paidStamp: 'PAYÉ', receipt: 'À réception', eom: 'Fin de mois', net: '{n} jours nets', amountDue: 'Montant à payer' },
  es: { rounding: 'Redondeo', signature: 'Firma', included: 'incluido', scanBank: 'Escanee con su app bancaria para pagar', scanUpi: 'Escanee con una app UPI para pagar', scanLink: 'Escanee para pagar en línea', payOnline: 'Pagar en línea', paidStamp: 'PAGADO', receipt: 'Al recibir', eom: 'Fin de mes', net: '{n} días', amountDue: 'Importe a pagar' },
  it: { rounding: 'Arrotondamento', signature: 'Firma', included: 'inclusa', scanBank: 'Scansiona con la tua app bancaria per pagare', scanUpi: 'Scansiona con un’app UPI per pagare', scanLink: 'Scansiona per pagare online', payOnline: 'Paga online', paidStamp: 'PAGATO', receipt: 'Alla ricezione', eom: 'Fine mese', net: '{n} giorni', amountDue: 'Importo da pagare' },
  pt: { rounding: 'Arredondamento', signature: 'Assinatura', included: 'incluído', scanBank: 'Digitalize com a app do seu banco para pagar', scanUpi: 'Digitalize com uma app UPI para pagar', scanLink: 'Digitalize para pagar online', payOnline: 'Pagar online', paidStamp: 'PAGO', receipt: 'Na receção', eom: 'Fim do mês', net: '{n} dias', amountDue: 'Valor a pagar' },
  nl: { rounding: 'Afronding', signature: 'Handtekening', included: 'inbegrepen', scanBank: 'Scan met je bankapp om te betalen', scanUpi: 'Scan met een UPI-app om te betalen', scanLink: 'Scan om online te betalen', payOnline: 'Online betalen', paidStamp: 'BETAALD', receipt: 'Direct te betalen', eom: 'Einde maand', net: '{n} dagen', amountDue: 'Te betalen' },
};

export const knownLanguage = (code) => LANGUAGES.some(([c]) => c === code) ? code : 'en';
export const pageWord = (language, key) => PAGE_WORDS[knownLanguage(language)][key] ?? PAGE_WORDS.en[key];
