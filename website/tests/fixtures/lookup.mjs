// Answers in the shapes Crossref, DataCite and Open Library document, written by hand for the tests
// (the live services are not reached from the tests). Works are real; the answers are trimmed.
export const CROSSREF = {
  // A journal article with five authors.
  '10.1038/nature14539': { status: 'ok', 'message-type': 'work', message: {
    DOI: '10.1038/nature14539', type: 'journal-article', title: ['Deep learning'], 'container-title': ['Nature'], 'short-container-title': ['Nature'],
    author: [{ given: 'Yann', family: 'LeCun', sequence: 'first' }, { given: 'Yoshua', family: 'Bengio', sequence: 'additional' }, { given: 'Geoffrey', family: 'Hinton', sequence: 'additional' },
      { given: 'Ana', family: 'da Silva', sequence: 'additional' }, { given: 'Martin Luther', family: 'King', suffix: 'Jr.', sequence: 'additional' }],
    issued: { 'date-parts': [[2015, 5, 27]] }, 'published-print': { 'date-parts': [[2015, 5, 28]] }, volume: '521', issue: '7553', page: '436-444', publisher: 'Springer Science and Business Media LLC',
    URL: 'http://dx.doi.org/10.1038/nature14539',
  } },
  // A group author and an article number, no pages.
  '10.1371/journal.pone.0193972': { status: 'ok', 'message-type': 'work', message: {
    DOI: '10.1371/journal.pone.0193972', type: 'journal-article', title: ['Estimating the reproducibility of a field'], 'container-title': ['PLOS ONE'],
    author: [{ name: 'Open Science Collaboration', sequence: 'first' }], issued: { 'date-parts': [[2018, 3, 12]] }, volume: '13', issue: '3', 'article-number': 'e0193972', publisher: 'Public Library of Science (PLoS)',
  } },
  // A chapter in an edited book.
  '10.1007/978-3-319-24277-4_9': { status: 'ok', 'message-type': 'work', message: {
    DOI: '10.1007/978-3-319-24277-4_9', type: 'book-chapter', title: ['Data visualization'], 'container-title': ['Handbook of Data Science'],
    author: [{ given: 'Maria', family: 'Rossi', sequence: 'first' }], editor: [{ given: 'John', family: 'Smith' }, { given: 'Wei', family: 'Zhang' }],
    issued: { 'date-parts': [[2016]] }, page: '201-230', publisher: 'Springer International Publishing', 'publisher-location': 'Cham', ISBN: ['9783319242767', '9783319242774'], 'edition-number': '2',
  } },
  // A book.
  '10.1093/oso/9780198520115.001.0001': { status: 'ok', 'message-type': 'work', message: {
    DOI: '10.1093/oso/9780198520115.001.0001', type: 'monograph', title: ['The selfish gene'], subtitle: ['40th anniversary edition'],
    author: [{ given: 'Richard', family: 'Dawkins', sequence: 'first' }], issued: { 'date-parts': [[null]] }, 'published-print': { 'date-parts': [[2016, 8]] }, publisher: 'Oxford University Press', ISBN: ['9780198788607'],
  } },
  // A proceedings paper.
  '10.1109/cvpr.2016.90': { status: 'ok', 'message-type': 'work', message: {
    DOI: '10.1109/cvpr.2016.90', type: 'proceedings-article', title: ['Deep Residual Learning for Image Recognition'],
    'container-title': ['2016 IEEE Conference on Computer Vision and Pattern Recognition (CVPR)'],
    author: [{ given: 'Kaiming', family: 'He' }, { given: 'Xiangyu', family: 'Zhang' }, { given: 'Shaoqing', family: 'Ren' }, { given: 'Jian', family: 'Sun' }],
    issued: { 'date-parts': [[2016, 6]] }, page: '770-778', publisher: 'IEEE', event: { name: 'CVPR 2016', location: 'Las Vegas, NV, USA' },
  } },
  // A preprint.
  '10.1101/2020.03.22.002386': { status: 'ok', 'message-type': 'work', message: {
    DOI: '10.1101/2020.03.22.002386', type: 'posted-content', subtype: 'preprint', title: ['A SARS-CoV-2 protein interaction map'],
    author: [{ given: 'David E.', family: 'Gordon' }, { given: 'Gwendolyn M.', family: 'Jang' }], institution: [{ name: 'bioRxiv' }],
    posted: { 'date-parts': [[2020, 3, 22]] }, issued: { 'date-parts': [[2020, 3, 22]] }, publisher: 'Cold Spring Harbor Laboratory',
  } },
  // A title in capitals with markup.
  '10.1002/anie.201000001': { status: 'ok', 'message-type': 'work', message: {
    DOI: '10.1002/anie.201000001', type: 'journal-article', title: ['THE ROLE OF <i>IN VITRO</i> MODELS IN CHEMISTRY'], 'container-title': ['Angewandte Chemie International Edition'],
    author: [{ given: 'K.', family: 'Müller' }], issued: { 'date-parts': [[2010, 1, 4]] }, volume: '49', issue: '1', page: '12-19',
  } },
};
export const DATACITE = {
  '10.48550/arxiv.1706.03762': { data: { id: '10.48550/arxiv.1706.03762', type: 'dois', attributes: {
    doi: '10.48550/arxiv.1706.03762', titles: [{ title: 'Attention Is All You Need' }],
    creators: [{ name: 'Vaswani, Ashish', givenName: 'Ashish', familyName: 'Vaswani', nameType: 'Personal' }, { name: 'Shazeer, Noam', givenName: 'Noam', familyName: 'Shazeer', nameType: 'Personal' }],
    publisher: 'arXiv', publicationYear: 2017, types: { resourceTypeGeneral: 'Preprint', resourceType: 'Article', bibtex: 'misc', citeproc: 'article' },
    url: 'https://arxiv.org/abs/1706.03762', dates: [{ date: '2017-06-12', dateType: 'Submitted' }, { date: '2017', dateType: 'Issued' }], version: '7',
  } } },
  '10.5281/zenodo.1234567': { data: { id: '10.5281/zenodo.1234567', type: 'dois', attributes: {
    doi: '10.5281/zenodo.1234567', titles: [{ title: 'Global river discharge measurements 1980–2020' }],
    creators: [{ name: 'Hydrology Data Group', nameType: 'Organizational' }, { name: 'Okafor, Chidi', nameType: 'Personal' }],
    publisher: { name: 'Zenodo' }, publicationYear: '2021', types: { resourceTypeGeneral: 'Dataset', resourceType: '', citeproc: 'dataset' },
    url: 'https://zenodo.org/record/1234567', dates: [{ date: '2021-04-09', dateType: 'Issued' }], version: '1.2',
  } } },
};
export const OPENLIBRARY = {
  '9780140449136': { 'ISBN:9780140449136': {
    title: 'Crime and Punishment', subtitle: 'A novel in six parts', authors: [{ name: 'Fyodor Dostoyevsky' }, { name: 'David McDuff' }],
    publishers: [{ name: 'Penguin Books' }], publish_places: [{ name: 'London' }], publish_date: 'May 1, 2003', number_of_pages: 720,
    identifiers: { isbn_10: ['0140449132'], isbn_13: ['9780140449136'] },
  } },
  '0198526636': { 'ISBN:0198526636': {
    title: 'A history of the world', authors: [{ name: 'J. M. Roberts' }], publishers: [{ name: 'Oxford University Press' }], publish_date: 'c1993.',
  } },
};

// Title search answers: Crossref's work list (six items, one more than asked) and Open Library's search docs.
const item = (doi, title, extra = {}) => ({ DOI: doi, type: 'journal-article', title: [title], author: [{ given: 'A.', family: 'Author' }], issued: { 'date-parts': [[2019]] }, 'container-title': ['Journal of Things'], ...extra });
export const CROSSREF_SEARCH = { status: 'ok', 'message-type': 'work-list', message: { 'total-results': 9000, items: [
  CROSSREF['10.1038/nature14539'].message,
  item('10.1101/2020.01.01.000001', 'Deep learning for biology', { type: 'posted-content', 'container-title': [], institution: [{ name: 'bioRxiv' }], publisher: 'Cold Spring Harbor Laboratory' }),
  item('10.1000/a3', 'Deep learning in medicine'),
  item('10.1000/a4', 'Deep learning: a review'),
  item('10.1000/a5', 'Learning deep architectures'),
  item('10.1000/a6', 'A sixth one that is not shown'),
] } };
export const OPENLIBRARY_SEARCH = { numFound: 3, start: 0, docs: [
  { key: '/works/OL1W', title: 'Deep learning', subtitle: 'Adaptive computation and machine learning', author_name: ['Ian Goodfellow', 'Yoshua Bengio', 'Aaron Courville'], first_publish_year: 2016, publisher: ['MIT Press', 'The MIT Press'], isbn: ['9780262035613'] },
  { key: '/works/OL2W', title: 'Deep Learning with Python', author_name: ['François Chollet'], first_publish_year: 2017, publisher: ['Manning'] },
  { key: '/works/OL3W', author_name: ['Nobody'] },
] };
