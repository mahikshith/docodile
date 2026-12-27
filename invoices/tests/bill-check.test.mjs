// Is it a bill at all? Papers people pick by mistake are asked about; odd-looking real bills are not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readInvoice, rowsFromText } from '../dist/invoice-read.js';
import { lookAt, isDoubtful, lookWords } from '../dist/bill-check.js';
import { readPages } from '../dist/reading.js';

const look = (text) => { const pages = text.split('\f').map(rowsFromText); return lookAt(pages, readInvoice(pages)); };
const NOT = {
emailAsk:`From: Tom Reed\nTo: Anna\nSubject: Invoice question\nHi Anna,\nCould you send me the invoice for last month when you get a chance? I think it was about $300.\nThanks, Tom`,
recipe:`Banana bread\n3 bananas\n250 g flour\n1.50 cups sugar\nBake at 180 C for 55 minutes\nServes 8`,
shopping:`milk\nbread\neggs\nbatteries\ncat food`,
lab:`Blood test results\nPatient Jane Smith\nHaemoglobin   13.40   12.00 - 15.50\nGlucose   5.10   3.90 - 5.60\nCollected 12/05/2026`,
school:`School report\nPupil: Sam Lee\nMathematics   B+\nEnglish   A\nTeacher comments: a good term\nDate: 12 June 2026`,
wifi:`Settings\nWi-Fi   On\nBluetooth   Off\nBattery   84%\n09:41`,
budget:`Household budget\nRent   1,200.00\nFood   450.00\nTravel   120.00\nTotal   1,770.00`,
tracking:`Your parcel is on its way\nTracking number 1Z999AA10123456784\nExpected delivery Thursday 14 May\nOut for delivery 08:12`,
cheque:`First Coast Bank\nPay Jane Smith\nTwo hundred dollars only\n$200.00\nDate 12/05/2026`,
gift:`Gift card\n$50\nHappy birthday!\nCode ABCD-1234-EFGH`,
trade:`Trade confirmation\nBought 10 shares of ACME\nPrice 45.20\nTrade date 12/05/2026\nSettlement date 14/05/2026`,
policy:`Certificate of motor insurance\nPolicy number MI-20441\nPolicyholder Jane Smith\nCover starts 1 May 2026\nCover ends 30 April 2027`,
whats:`Hola! vienes hoy?\nSí, a las 8\nTe debo 15,00 € de la cena\nVale!`,
poster:`SUMMER SALE\nUp to 50% off\nShoes from $19.99\nBags from $24.99\nThis weekend only`,
slide:`Q2 results\nRevenue up 12%\nTotal revenue $4.20m\nNext steps`,
map:`Turn left onto High Street\n350 m\nArrive 14:32\n12 min (4.2 km)`,
form:`Application form\nFirst name\nLast name\nDate of birth\nAddress\nSignature`,
score:`Final score\nLions 24\nTigers 17\nSaturday 9 May 2026`,
fr:`Chère Madame,\nVotre rendez-vous est confirmé le 12 mai 2026 à 10h30.\nMerci d'apporter votre carte.\nCordialement`,
menuit:`Osteria\nAntipasti\nBruschetta   6,00\nPrimi piatti\nCarbonara   12,00\nCoperto 2,00`,
taxform:`Form W-2 Wage and Tax Statement 2025\nEmployer identification number 12-3456789\nWages, tips, other compensation   52,000.00\nFederal income tax withheld   6,100.00`,

bank: `First Coast Bank\nAccount statement\nStatement period 1 May 2026 to 31 May 2026\n01/05/2026   Opening balance   1,204.11\n03/05/2026   Card payment TESCO   45.20   1,158.91\n31/05/2026   Closing balance   2,518.91`,
payslip: `Acme Ltd\nPayslip\nPay date: 28/05/2026\nGross pay   3,020.00\nPAYE tax   394.40\nNet pay   2,316.88`,
lohn: `Muster GmbH\nLohnabrechnung Mai 2026\nBruttolohn   3.200,00\nLohnsteuer   412,00\nNettolohn   2.148,00`,
menu: `Trattoria Bella\nStarters\nBruschetta   $8.50\nMains\nLasagne   $16.00\nPrices include tax.`,
delivery: `Delivery note\nNorthwind Ltd\nDate 12/05/2026\nOffice chair   4\nReceived by:`,
contract: `Rental agreement\nThe rent is $1,450.00 a month, due on the first day of each month.\nThe term is 12 months.`,
};
const BILLS = {
frresto:`LE PETIT BISTRO\n12 rue de Lyon 69001 Lyon\nTable 4   2 couverts\nPlats   2   36,00\nDesserts   1   8,00\nTotal TTC   44,00\nTVA 10%   4,00\nCB   44,00\n12/05/2026 13:22`,
es:`Bar Manolo\nCIF B12345674\nTicket 0032\n2 Cafés   3,00\n1 Tostada   2,40\nTOTAL   5,40\nIVA incluido\n12/05/2026`,
it:`Panificio Rossi\nDOCUMENTO COMMERCIALE\nPane   3,20\nTOTALE COMPLESSIVO   3,20\ndi cui IVA   0,12\nPagamento contante   3,20\n12-05-2026 09:14`,
nl:`Albert Heijn\nBonuskaart\nMelk   1,29\nBrood   2,49\nTotaal   3,78\nPinnen   3,78\nBTW 9%\n12-05-2026`,
hand:`Mike's Plumbing\n12 May 2026\nFix tap   60.00\nNew washer   5.00\nTotal   65.00`,
fuel:`SHELL MILL ROAD\nPUMP 3 UNLEADED\n32.10 L @ 1.459\nTOTAL GBP 46.83\nVAT 20%   7.81\nVISA DEBIT\n12/05/26 08:01`,
parking:`CITY PARKING\nEntry 12/05/2026 09:12\nExit 12/05/2026 11:40\nPaid $12.00\nReceipt 88213`,
utility:`Northern Water\nYour account number 4471-22\nBill date 2 May 2026\nTotal to pay £88.12\nPlease pay by 16 May 2026`,
hotel:`Hotel Sole\nGuest: J Smith\nRoom 204   2 nights   240.00\nCity tax   8.00\nTotal   248.00\nBalance due   0.00\nCheck out 12/05/2026`,
pt:`Padaria Central\nNIF 501234567\nFatura Simplificada FS 1/2201\nPão   1,20\nTotal   1,20\n12-05-2026`,
sub:`Payment to Cloudly\nInvoice number 7F2A-0003\nPro plan   $20.00\nTotal   $20.00\nAmount paid   $20.00`,

wordy: `Invoice\nNo. 12\nTotal   45.00`,
unreadable: `T4X INVO1CE\nTAX INVOICE\nN0,7 JLN\n10-05-2007`,
receiptMail: `From: Cloudly <billing@cloudly.example>\nSubject: Your receipt\nOrder total   $20.00\nPaid 12 May 2026`,
};
test('pictures and papers that are not bills are asked about', () => { for (const [name, text] of Object.entries(NOT)) { const got = look(text); assert.notEqual(got.is, 'bill', name + ' passed as a bill with ' + got.points); } });
test('real bills in seven languages are never asked about, however plain', () => { for (const [name, text] of Object.entries(BILLS)) { const got = look(text); assert.equal(got.is, 'bill', name + ': ' + JSON.stringify(got)); } });
test('it says what the paper looks like', () => {
  assert.equal(look(NOT.bank).what, 'a bank statement'); assert.equal(look(NOT.lohn).what, 'a payslip'); assert.equal(look(NOT.menu).what, 'a menu'); assert.equal(look(NOT.emailAsk).what, 'an email');
  assert.equal(look('').is, 'blank'); assert.equal(look('| ~ .').is, 'blank'); assert.equal(lookAt([], null).is, 'blank'); assert.match(lookWords(look(NOT.menu)), /looks like a menu/);
});
test('set aside until the person says so, and an e-invoice never is', () => {
  const r = readPages([rowsFromText(NOT.menu)]); assert.ok(isDoubtful(r)); assert.ok(!isDoubtful({ ...r, sure: true })); assert.ok(!isDoubtful({ fields: {}, einvoice: true })); assert.ok(!isDoubtful(null));
});
