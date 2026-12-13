// One record for each source type, and how each of the nine styles prints it (the entry, then the in-text citation or first note).
// *Stars* mark italics and ^ a superscript. Checked by hand against the manuals' examples where they give one; see docs/conversions.md for the forms built from the nearest documented type.
export const RECORDS = {
 "book": {
  "type": "book",
  "author": [
   "Endicott, Timothy"
  ],
  "title": "Administrative law",
  "edition": "4",
  "publisher": "OUP",
  "place": "Oxford",
  "issued": {
   "year": 2018
  }
 },
 "chapter": {
  "type": "chapter",
  "author": [
   "Pila, Justine"
  ],
  "title": "The value of authorship in the digital environment",
  "editor": [
   "Dutton, William H.",
   "Jeffreys, Paul W."
  ],
  "container": "World wide research: reshaping the sciences and humanities in the century of information",
  "publisher": "MIT Press",
  "place": "Cambridge, MA",
  "pages": "93-113",
  "issued": {
   "year": 2010
  }
 },
 "journal": {
  "type": "article-journal",
  "author": [
   "Saha, Somnath",
   "Saint, Sanjay",
   "Christakis, Dimitri A."
  ],
  "title": "Impact Factor: A Valid Measure of Journal Quality?",
  "container": "Journal of the Medical Library Association",
  "containerShort": "J Med Libr Assoc",
  "volume": "91",
  "issue": "1",
  "pages": "42-46",
  "issued": {
   "year": 2003,
   "month": 1
  },
  "doi": "10.1234/jmla.91.1.42"
 },
 "news": {
  "type": "article-newspaper",
  "author": [
   "Croft, Jane"
  ],
  "title": "Supreme Court warns on quality",
  "container": "Financial Times",
  "place": "London",
  "pages": "3",
  "issued": {
   "year": 2010,
   "month": 7,
   "day": 1
  }
 },
 "magazine": {
  "type": "article-magazine",
  "author": [
   "Lepore, Jill"
  ],
  "title": "The cobweb",
  "container": "The New Yorker",
  "volume": "91",
  "issue": "1",
  "pages": "34-41",
  "issued": {
   "year": 2015,
   "month": 1,
   "day": 26
  }
 },
 "web": {
  "type": "webpage",
  "author": [
   "Cole, Sarah"
  ],
  "title": "Virtual friend fires employee",
  "container": "Naked Law",
  "url": "www.nakedlaw.com/2009/05/index.html",
  "issued": {
   "year": 2009,
   "month": 5,
   "day": 1
  },
  "accessed": {
   "year": 2009,
   "month": 11,
   "day": 19
  }
 },
 "thesis": {
  "type": "thesis",
  "author": [
   "Herberg, Javan"
  ],
  "title": "Injunctive relief for wrongful termination of employment",
  "genre": "DPhil thesis",
  "publisher": "University of Oxford",
  "place": "Oxford",
  "issued": {
   "year": 1989
  }
 },
 "report": {
  "type": "report",
  "author": [
   {
    "literal": "Law Commission"
   }
  ],
  "title": "Reforming bribery",
  "number": "Law Com No 313",
  "issued": {
   "year": 2008
  }
 },
 "conf": {
  "type": "paper-conference",
  "author": [
   "Doe, Jane"
  ],
  "title": "A talk",
  "container": "Annual Meeting of the Society",
  "place": "Chicago, IL",
  "issued": {
   "year": 2019,
   "month": 8,
   "day": 8
  }
 },
 "video": {
  "type": "video",
  "author": [
   "Smith, Ann"
  ],
  "title": "How to cite",
  "container": "YouTube",
  "url": "https://youtu.be/x",
  "issued": {
   "year": 2020,
   "month": 3,
   "day": 2
  }
 },
 "dict": {
  "type": "entry-encyclopedia",
  "author": [
   {
    "literal": "Merriam-Webster"
   }
  ],
  "title": "Semantics",
  "container": "Merriam-Webster.com dictionary",
  "url": "https://www.merriam-webster.com/dictionary/semantics",
  "accessed": {
   "year": 2020,
   "month": 1,
   "day": 4
  }
 },
 "preprint": {
  "type": "preprint",
  "author": [
   "Vaswani, Ashish"
  ],
  "title": "Attention is all you need",
  "publisher": "arXiv",
  "number": "1706.03762",
  "issued": {
   "year": 2017
  },
  "doi": "10.48550/arXiv.1706.03762"
 },
 "blog": {
  "type": "blog-post",
  "author": [
   "Klymkowsky, Mike"
  ],
  "title": "Can we talk scientifically about free will?",
  "container": "Sci-Ed",
  "issued": {
   "year": 2018,
   "month": 9,
   "day": 15
  },
  "url": "https://blogs.plos.org/scied/2018/09/15/free-will/"
 },
 "post": {
  "type": "post",
  "author": [
   {
    "literal": "NASA"
   }
  ],
  "handle": "NASA",
  "title": "Our Perseverance rover landed on Mars today after a seven month journey through space and it is already sending back pictures of the crater",
  "container": "X",
  "issued": {
   "year": 2021,
   "month": 2,
   "day": 18
  },
  "url": "https://x.com/NASA/status/1"
 },
 "podcast": {
  "type": "podcast",
  "host": [
   "Glass, Ira"
  ],
  "title": "Amusement park",
  "number": "443",
  "container": "This American Life",
  "publisher": "WBEZ Chicago",
  "issued": {
   "year": 2011,
   "month": 8,
   "day": 12
  },
  "url": "https://www.thisamericanlife.org/443/amusement-park"
 },
 "film": {
  "type": "film",
  "director": [
   "Bigelow, Kathryn"
  ],
  "title": "The hurt locker",
  "publisher": "Voltage Pictures",
  "issued": {
   "year": 2008
  }
 },
 "tv": {
  "type": "tv-episode",
  "author": [
   "Oakley, Bill",
   "Weinstein, Josh"
  ],
  "director": [
   "Kirkland, Mark"
  ],
  "producer": [
   "Groening, Matt"
  ],
  "title": "Treehouse of horror V",
  "volume": "6",
  "number": "6",
  "container": "The Simpsons",
  "publisher": "Fox",
  "issued": {
   "year": 1994,
   "month": 10,
   "day": 30
  }
 },
 "case1": {
  "type": "legal-case",
  "title": "Corr v IBC Vehicles Ltd",
  "number": "[2008] UKHL 13",
  "volume": "1",
  "container": "AC",
  "pages": "884",
  "issued": {
   "year": 2008
  },
  "squareYear": true
 },
 "act": {
  "type": "legislation",
  "title": "Human Rights Act 1998",
  "number": "c. 42",
  "section": "s 15(1)(b)",
  "issued": {
   "year": 1998
  },
  "url": "https://www.legislation.gov.uk/ukpga/1998/42",
  "accessed": {
   "year": 2024,
   "month": 1,
   "day": 5
  }
 },
 "ai": {
  "type": "software",
  "aiChat": true,
  "author": [
   {
    "literal": "OpenAI"
   }
  ],
  "title": "ChatGPT",
  "edition": "Mar 14 version",
  "publisher": "OpenAI",
  "issued": {
   "year": 2023,
   "month": 3,
   "day": 14
  },
  "url": "https://chat.openai.com/chat"
 },
 "dataset": {
  "type": "dataset",
  "author": [
   {
    "literal": "Pew Research Center"
   }
  ],
  "title": "American trends panel wave 26",
  "edition": "2",
  "publisher": "Pew Research Center",
  "issued": {
   "year": 2018
  },
  "doi": "10.5555/pew.26"
 },
 "pres": {
  "type": "presentation",
  "author": [
   "Evans, Arthur C., Jr."
  ],
  "title": "Gun violence: An event on the power of community",
  "medium": "Conference presentation",
  "container": "APA 2019 Convention",
  "place": "Chicago, IL, United States",
  "issued": {
   "year": 2019,
   "month": 8,
   "day": 8
  }
 },
 "art": {
  "type": "artwork",
  "author": [
   "van Gogh, Vincent"
  ],
  "title": "The starry night",
  "medium": "Painting",
  "publisher": "Museum of Modern Art",
  "place": "New York, NY, United States",
  "issued": {
   "year": 1889
  }
 },
 "interview": {
  "type": "interview",
  "author": [
   "Morrison, Toni"
  ],
  "interviewer": [
   "Charlie Rose"
  ],
  "title": "Toni Morrison on her novels",
  "container": "Charlie Rose",
  "issued": {
   "year": 1993,
   "month": 5,
   "day": 7
  }
 }
};
export const PRINTED = {
 "book": {
  "apa7": [
   "Endicott, T. (2018). *Administrative law* (4th ed.). OUP.",
   "(Endicott, 2018)"
  ],
  "mla9": [
   "Endicott, Timothy. *Administrative Law*. 4th ed., OUP, 2018.",
   "(Endicott)"
  ],
  "chicago17-notes": [
   "Endicott, Timothy. *Administrative Law*. 4th ed. Oxford: OUP, 2018.",
   "Timothy Endicott, *Administrative Law*, 4th ed. (Oxford: OUP, 2018)."
  ],
  "chicago17-author-date": [
   "Endicott, Timothy. 2018. *Administrative Law*. 4th ed. Oxford: OUP.",
   "(Endicott 2018)"
  ],
  "harvard": [
   "Endicott, T. (2018) *Administrative law*. 4th edn. Oxford: OUP.",
   "(Endicott, 2018)"
  ],
  "ieee": [
   "T. Endicott, *Administrative Law*, 4th ed. Oxford: OUP, 2018.",
   "[1]"
  ],
  "ama11": [
   "Endicott T. *Administrative Law*. 4th ed. OUP; 2018.",
   "^1"
  ],
  "vancouver": [
   "Endicott T. Administrative law. 4th ed. Oxford: OUP; 2018.",
   "(1)"
  ],
  "oscola4": [
   "Endicott T, *Administrative Law* (4th edn, OUP 2018)",
   "Timothy Endicott, *Administrative Law* (4th edn, OUP 2018)."
  ]
 },
 "chapter": {
  "apa7": [
   "Pila, J. (2010). The value of authorship in the digital environment. In W. H. Dutton & P. W. Jeffreys (Eds.), *World wide research: Reshaping the sciences and humanities in the century of information* (pp. 93–113). MIT Press.",
   "(Pila, 2010)"
  ],
  "mla9": [
   "Pila, Justine. “The Value of Authorship in the Digital Environment.” *World Wide Research: Reshaping the Sciences and Humanities in the Century of Information*, edited by William H. Dutton and Paul W. Jeffreys, MIT Press, 2010, pp. 93-113.",
   "(Pila)"
  ],
  "chicago17-notes": [
   "Pila, Justine. “The Value of Authorship in the Digital Environment.” In *World Wide Research: Reshaping the Sciences and Humanities in the Century of Information*, edited by William H. Dutton and Paul W. Jeffreys, 93–113. Cambridge, MA: MIT Press, 2010.",
   "Justine Pila, “The Value of Authorship in the Digital Environment,” in *World Wide Research: Reshaping the Sciences and Humanities in the Century of Information*, ed. William H. Dutton and Paul W. Jeffreys (Cambridge, MA: MIT Press, 2010), 93–113."
  ],
  "chicago17-author-date": [
   "Pila, Justine. 2010. “The Value of Authorship in the Digital Environment.” In *World Wide Research: Reshaping the Sciences and Humanities in the Century of Information*, edited by William H. Dutton and Paul W. Jeffreys, 93–113. Cambridge, MA: MIT Press.",
   "(Pila 2010)"
  ],
  "harvard": [
   "Pila, J. (2010) ‘The value of authorship in the digital environment’, in Dutton, W.H. and Jeffreys, P.W. (eds) *World wide research: Reshaping the sciences and humanities in the century of information*. Cambridge, MA: MIT Press, pp. 93–113.",
   "(Pila, 2010)"
  ],
  "ieee": [
   "J. Pila, “The value of authorship in the digital environment,” in *World Wide Research: Reshaping the Sciences and Humanities in the Century of Information*, W. H. Dutton and P. W. Jeffreys, Eds. Cambridge, MA: MIT Press, 2010, pp. 93–113.",
   "[1]"
  ],
  "ama11": [
   "Pila J. The value of authorship in the digital environment. In: Dutton WH, Jeffreys PW, eds. *World Wide Research: Reshaping the Sciences and Humanities in the Century of Information*. MIT Press; 2010:93-113.",
   "^1"
  ],
  "vancouver": [
   "Pila J. The value of authorship in the digital environment. In: Dutton WH, Jeffreys PW, editors. World wide research: reshaping the sciences and humanities in the century of information. Cambridge, MA: MIT Press; 2010. p. 93-113.",
   "(1)"
  ],
  "oscola4": [
   "Pila J, ‘The Value of Authorship in the Digital Environment’ in William H Dutton and Paul W Jeffreys (eds), *World Wide Research: Reshaping the Sciences and Humanities in the Century of Information* (MIT Press 2010)",
   "Justine Pila, ‘The Value of Authorship in the Digital Environment’ in William H Dutton and Paul W Jeffreys (eds), *World Wide Research: Reshaping the Sciences and Humanities in the Century of Information* (MIT Press 2010)."
  ]
 },
 "journal": {
  "apa7": [
   "Saha, S., Saint, S., & Christakis, D. A. (2003). Impact factor: A valid measure of journal quality? *Journal of the Medical Library Association*, *91*(1), 42–46. https://doi.org/10.1234/jmla.91.1.42",
   "(Saha et al., 2003)"
  ],
  "mla9": [
   "Saha, Somnath, et al. “Impact Factor: A Valid Measure of Journal Quality?” *Journal of the Medical Library Association*, vol. 91, no. 1, Jan. 2003, pp. 42-46, https://doi.org/10.1234/jmla.91.1.42.",
   "(Saha et al.)"
  ],
  "chicago17-notes": [
   "Saha, Somnath, Sanjay Saint, and Dimitri A. Christakis. “Impact Factor: A Valid Measure of Journal Quality?” *Journal of the Medical Library Association* 91, no. 1 (January 2003): 42–46. https://doi.org/10.1234/jmla.91.1.42.",
   "Somnath Saha, Sanjay Saint, and Dimitri A. Christakis, “Impact Factor: A Valid Measure of Journal Quality?” *Journal of the Medical Library Association* 91, no. 1 (January 2003): 42–46, https://doi.org/10.1234/jmla.91.1.42."
  ],
  "chicago17-author-date": [
   "Saha, Somnath, Sanjay Saint, and Dimitri A. Christakis. 2003. “Impact Factor: A Valid Measure of Journal Quality?” *Journal of the Medical Library Association* 91, no. 1 (January): 42–46. https://doi.org/10.1234/jmla.91.1.42.",
   "(Saha, Saint, and Christakis 2003)"
  ],
  "harvard": [
   "Saha, S., Saint, S. and Christakis, D.A. (2003) ‘Impact factor: A valid measure of journal quality?’, *Journal of the Medical Library Association*, 91(1), pp. 42–46. Available at: https://doi.org/10.1234/jmla.91.1.42.",
   "(Saha, Saint and Christakis, 2003)"
  ],
  "ieee": [
   "S. Saha, S. Saint, and D. A. Christakis, “Impact factor: A valid measure of journal quality?” *J Med Libr Assoc*, vol. 91, no. 1, pp. 42–46, Jan. 2003, doi: 10.1234/jmla.91.1.42.",
   "[1]"
  ],
  "ama11": [
   "Saha S, Saint S, Christakis DA. Impact factor: a valid measure of journal quality? *J Med Libr Assoc*. 2003;91(1):42-46. doi:10.1234/jmla.91.1.42",
   "^1"
  ],
  "vancouver": [
   "Saha S, Saint S, Christakis DA. Impact factor: a valid measure of journal quality? J Med Libr Assoc. 2003 Jan;91(1):42-6. doi: 10.1234/jmla.91.1.42",
   "(1)"
  ],
  "oscola4": [
   "Saha S, Saint S and Christakis DA, ‘Impact Factor: A Valid Measure of Journal Quality?’ (2003) 91(1) J Med Libr Assoc 42",
   "Somnath Saha, Sanjay Saint and Dimitri A Christakis, ‘Impact Factor: A Valid Measure of Journal Quality?’ (2003) 91(1) J Med Libr Assoc 42."
  ]
 },
 "news": {
  "apa7": [
   "Croft, J. (2010, July 1). Supreme Court warns on quality. *Financial Times*, 3.",
   "(Croft, 2010)"
  ],
  "mla9": [
   "Croft, Jane. “Supreme Court Warns on Quality.” *Financial Times*, 1 July 2010, p. 3.",
   "(Croft)"
  ],
  "chicago17-notes": [
   "Croft, Jane. “Supreme Court Warns on Quality.” *Financial Times*, July 1, 2010, 3.",
   "Jane Croft, “Supreme Court Warns on Quality,” *Financial Times*, July 1, 2010."
  ],
  "chicago17-author-date": [
   "Croft, Jane. 2010. “Supreme Court Warns on Quality.” *Financial Times*, July 1, 2010, 3.",
   "(Croft 2010)"
  ],
  "harvard": [
   "Croft, J. (2010) ‘Supreme Court warns on quality’, *Financial Times*, 1 July, p. 3.",
   "(Croft, 2010)"
  ],
  "ieee": [
   "J. Croft, “Supreme Court warns on quality,” *Financial Times*, p. 3, Jul. 1, 2010.",
   "[1]"
  ],
  "ama11": [
   "Croft J. Supreme Court warns on quality. *Financial Times*. July 1, 2010:3.",
   "^1"
  ],
  "vancouver": [
   "Croft J. Supreme Court warns on quality. Financial Times. 2010 Jul 1:3.",
   "(1)"
  ],
  "oscola4": [
   "Croft J, ‘Supreme Court Warns on Quality’ *Financial Times* (London, 1 July 2010) 3",
   "Jane Croft, ‘Supreme Court Warns on Quality’ *Financial Times* (London, 1 July 2010) 3."
  ]
 },
 "magazine": {
  "apa7": [
   "Lepore, J. (2015, January 26). The cobweb. *The New Yorker*, *91*(1), 34–41.",
   "(Lepore, 2015)"
  ],
  "mla9": [
   "Lepore, Jill. “The Cobweb.” *The New Yorker*, vol. 91, no. 1, 26 Jan. 2015, pp. 34-41.",
   "(Lepore)"
  ],
  "chicago17-notes": [
   "Lepore, Jill. “The Cobweb.” *The New Yorker*, January 26, 2015, 34–41.",
   "Jill Lepore, “The Cobweb,” *The New Yorker*, January 26, 2015."
  ],
  "chicago17-author-date": [
   "Lepore, Jill. 2015. “The Cobweb.” *The New Yorker*, January 26, 2015, 34–41.",
   "(Lepore 2015)"
  ],
  "harvard": [
   "Lepore, J. (2015) ‘The cobweb’, *The New Yorker*, 91(1), pp. 34–41.",
   "(Lepore, 2015)"
  ],
  "ieee": [
   "J. Lepore, “The cobweb,” *The New Yorker*, vol. 91, no. 1, pp. 34–41, Jan. 2015.",
   "[1]"
  ],
  "ama11": [
   "Lepore J. The cobweb. *The New Yorker*. 2015;91(1):34-41.",
   "^1"
  ],
  "vancouver": [
   "Lepore J. The cobweb. The New Yorker. 2015 Jan 26;91(1):34-41.",
   "(1)"
  ],
  "oscola4": [
   "Lepore J, ‘The Cobweb’ *The New Yorker* (26 January 2015) 34",
   "Jill Lepore, ‘The Cobweb’ *The New Yorker* (26 January 2015) 34."
  ]
 },
 "web": {
  "apa7": [
   "Cole, S. (2009, May 1). *Virtual friend fires employee*. Naked Law. www.nakedlaw.com/2009/05/index.html",
   "(Cole, 2009)"
  ],
  "mla9": [
   "Cole, Sarah. “Virtual Friend Fires Employee.” *Naked Law*, 1 May 2009, www.nakedlaw.com/2009/05/index.html. Accessed 19 Nov. 2009.",
   "(Cole)"
  ],
  "chicago17-notes": [
   "Cole, Sarah. “Virtual Friend Fires Employee.” Naked Law. May 1, 2009. www.nakedlaw.com/2009/05/index.html.",
   "Sarah Cole, “Virtual Friend Fires Employee,” Naked Law, May 1, 2009, www.nakedlaw.com/2009/05/index.html."
  ],
  "chicago17-author-date": [
   "Cole, Sarah. 2009. “Virtual Friend Fires Employee.” Naked Law. May 1, 2009. www.nakedlaw.com/2009/05/index.html.",
   "(Cole 2009)"
  ],
  "harvard": [
   "Cole, S. (2009) *Virtual friend fires employee*. Available at: www.nakedlaw.com/2009/05/index.html (Accessed: 19 November 2009).",
   "(Cole, 2009)"
  ],
  "ieee": [
   "S. Cole, “Virtual friend fires employee,” Naked Law, May 1, 2009. Accessed: Nov. 19, 2009. [Online]. Available: www.nakedlaw.com/2009/05/index.html",
   "[1]"
  ],
  "ama11": [
   "Cole S. Virtual friend fires employee. Naked Law. Published May 1, 2009. Accessed November 19, 2009. www.nakedlaw.com/2009/05/index.html",
   "^1"
  ],
  "vancouver": [
   "Cole S. Virtual friend fires employee [Internet]. Naked Law; 2009 May 1 [cited 2009 Nov 19]. Available from: www.nakedlaw.com/2009/05/index.html",
   "(1)"
  ],
  "oscola4": [
   "Cole S, ‘Virtual Friend Fires Employee’ (*Naked Law*, 1 May 2009) <www.nakedlaw.com/2009/05/index.html> accessed 19 November 2009",
   "Sarah Cole, ‘Virtual Friend Fires Employee’ (*Naked Law*, 1 May 2009) <www.nakedlaw.com/2009/05/index.html> accessed 19 November 2009."
  ]
 },
 "thesis": {
  "apa7": [
   "Herberg, J. (1989). *Injunctive relief for wrongful termination of employment* [DPhil thesis, University of Oxford].",
   "(Herberg, 1989)"
  ],
  "mla9": [
   "Herberg, Javan. *Injunctive Relief for Wrongful Termination of Employment*. 1989. University of Oxford, DPhil thesis.",
   "(Herberg)"
  ],
  "chicago17-notes": [
   "Herberg, Javan. “Injunctive Relief for Wrongful Termination of Employment.” DPhil thesis, University of Oxford, 1989.",
   "Javan Herberg, “Injunctive Relief for Wrongful Termination of Employment” (DPhil thesis, University of Oxford, 1989)."
  ],
  "chicago17-author-date": [
   "Herberg, Javan. 1989. “Injunctive Relief for Wrongful Termination of Employment.” DPhil thesis, University of Oxford.",
   "(Herberg 1989)"
  ],
  "harvard": [
   "Herberg, J. (1989) *Injunctive relief for wrongful termination of employment*. DPhil thesis. University of Oxford.",
   "(Herberg, 1989)"
  ],
  "ieee": [
   "J. Herberg, “Injunctive relief for wrongful termination of employment,” DPhil thesis, University of Oxford, Oxford, 1989.",
   "[1]"
  ],
  "ama11": [
   "Herberg J. *Injunctive Relief for Wrongful Termination of Employment*. DPhil thesis. University of Oxford; 1989.",
   "^1"
  ],
  "vancouver": [
   "Herberg J. Injunctive relief for wrongful termination of employment [dissertation]. Oxford: University of Oxford; 1989.",
   "(1)"
  ],
  "oscola4": [
   "Herberg J, ‘Injunctive Relief for Wrongful Termination of Employment’ (DPhil thesis, University of Oxford 1989)",
   "Javan Herberg, ‘Injunctive Relief for Wrongful Termination of Employment’ (DPhil thesis, University of Oxford 1989)."
  ]
 },
 "report": {
  "apa7": [
   "Law Commission. (2008). *Reforming bribery* (Report No. Law Com No 313).",
   "(Law Commission, 2008)"
  ],
  "mla9": [
   "Law Commission. *Reforming Bribery*. Report no. Law Com No 313, 2008.",
   "(Law Commission)"
  ],
  "chicago17-notes": [
   "Law Commission. *Reforming Bribery*. Report no. Law Com No 313. 2008.",
   "Law Commission, *Reforming Bribery*, report no. Law Com No 313 (2008)."
  ],
  "chicago17-author-date": [
   "Law Commission. 2008. *Reforming Bribery*. Report no. Law Com No 313.",
   "(Law Commission 2008)"
  ],
  "harvard": [
   "Law Commission (2008) *Reforming bribery*. Report no. Law Com No 313.",
   "(Law Commission, 2008)"
  ],
  "ieee": [
   "Law Commission, “Reforming bribery,” Rep. Law Com No 313, 2008.",
   "[1]"
  ],
  "ama11": [
   "Law Commission. *Reforming Bribery*. 2008. Law Com No 313.",
   "^1"
  ],
  "vancouver": [
   "Law Commission. Reforming bribery. 2008. Report No.: Law Com No 313.",
   "(1)"
  ],
  "oscola4": [
   "Law Commission, *Reforming Bribery* (Law Com No 313, 2008)",
   "Law Commission, *Reforming Bribery* (Law Com No 313, 2008)."
  ]
 },
 "conf": {
  "apa7": [
   "Doe, J. (2019). A talk. In *Annual Meeting of the Society*.",
   "(Doe, 2019)"
  ],
  "mla9": [
   "Doe, Jane. “A Talk.” *Annual Meeting of the Society*, 2019.",
   "(Doe)"
  ],
  "chicago17-notes": [
   "Doe, Jane. “A Talk.” In *Annual Meeting of the Society*. Chicago, IL, 2019.",
   "Jane Doe, “A Talk,” in *Annual Meeting of the Society* (Chicago, IL, 2019)."
  ],
  "chicago17-author-date": [
   "Doe, Jane. 2019. “A Talk.” In *Annual Meeting of the Society*. Chicago, IL.",
   "(Doe 2019)"
  ],
  "harvard": [
   "Doe, J. (2019) ‘A talk’, in *Annual Meeting of the Society*. Chicago, IL.",
   "(Doe, 2019)"
  ],
  "ieee": [
   "J. Doe, “A talk,” in *Annual Meeting of the Society*, Chicago, IL, Aug. 2019.",
   "[1]"
  ],
  "ama11": [
   "Doe J. A talk. Presented at: Annual Meeting of the Society; August 8, 2019; Chicago, IL.",
   "^1"
  ],
  "vancouver": [
   "Doe J. A talk. In: Annual Meeting of the Society. 2019 Aug 8; Chicago, IL.",
   "(1)"
  ],
  "oscola4": [
   "Doe J, ‘A Talk’ (Annual Meeting of the Society, Chicago, IL, 8 August 2019)",
   "Jane Doe, ‘A Talk’ (Annual Meeting of the Society, Chicago, IL, 8 August 2019)."
  ]
 },
 "video": {
  "apa7": [
   "Smith, A. (2020, March 2). *How to cite* [Video]. YouTube. https://youtu.be/x",
   "(Smith, 2020)"
  ],
  "mla9": [
   "Smith, Ann. “How to Cite.” *YouTube*, 2 Mar. 2020, youtu.be/x.",
   "(Smith)"
  ],
  "chicago17-notes": [
   "Smith, Ann. “How to Cite.” YouTube video. March 2, 2020. https://youtu.be/x.",
   "Ann Smith, “How to Cite,” YouTube video, March 2, 2020, https://youtu.be/x."
  ],
  "chicago17-author-date": [
   "Smith, Ann. 2020. “How to Cite.” YouTube video. March 2, 2020. https://youtu.be/x.",
   "(Smith 2020)"
  ],
  "harvard": [
   "Smith, A. (2020) *How to cite*. Available at: https://youtu.be/x.",
   "(Smith, 2020)"
  ],
  "ieee": [
   "A. Smith, “How to cite,” YouTube, Mar. 2, 2020. [Online Video]. Available: https://youtu.be/x",
   "[1]"
  ],
  "ama11": [
   "Smith A. How to cite. YouTube. Published March 2, 2020. https://youtu.be/x",
   "^1"
  ],
  "vancouver": [
   "Smith A. How to cite [video on the Internet]. YouTube; 2020 Mar 2. Available from: https://youtu.be/x",
   "(1)"
  ],
  "oscola4": [
   "Smith A, ‘How to Cite’ (*YouTube*, 2 March 2020) <https://youtu.be/x>",
   "Ann Smith, ‘How to Cite’ (*YouTube*, 2 March 2020) <https://youtu.be/x>."
  ]
 },
 "dict": {
  "apa7": [
   "Merriam-Webster. (n.d.). Semantics. In *Merriam-Webster.com dictionary*. Retrieved January 4, 2020, from https://www.merriam-webster.com/dictionary/semantics",
   "(Merriam-Webster, n.d.)"
  ],
  "mla9": [
   "Merriam-Webster. “Semantics.” *Merriam-Webster.com dictionary*, www.merriam-webster.com/dictionary/semantics. Accessed 4 Jan. 2020.",
   "(Merriam-Webster)"
  ],
  "chicago17-notes": [
   "Merriam-Webster. “Semantics.” In *Merriam-Webster.com dictionary*. https://www.merriam-webster.com/dictionary/semantics.",
   "Merriam-Webster, “Semantics,” in *Merriam-Webster.com dictionary*, https://www.merriam-webster.com/dictionary/semantics."
  ],
  "chicago17-author-date": [
   "Merriam-Webster. n.d. “Semantics.” In *Merriam-Webster.com dictionary*. https://www.merriam-webster.com/dictionary/semantics.",
   "(Merriam-Webster, n.d.)"
  ],
  "harvard": [
   "Merriam-Webster (no date) ‘Semantics’, in *Merriam-Webster.com dictionary*. Available at: https://www.merriam-webster.com/dictionary/semantics (Accessed: 4 January 2020).",
   "(Merriam-Webster, no date)"
  ],
  "ieee": [
   "Merriam-Webster, “Semantics,” Merriam-Webster.com dictionary. Accessed: Jan. 4, 2020. [Online]. Available: https://www.merriam-webster.com/dictionary/semantics",
   "[1]"
  ],
  "ama11": [
   "Merriam-Webster. Semantics. In: *Merriam-Webster.com dictionary*. Accessed January 4, 2020. https://www.merriam-webster.com/dictionary/semantics",
   "^1"
  ],
  "vancouver": [
   "Merriam-Webster. Semantics [Internet]. Merriam-Webster.com dictionary; [cited 2020 Jan 4]. Available from: https://www.merriam-webster.com/dictionary/semantics",
   "(1)"
  ],
  "oscola4": [
   "Merriam-Webster, ‘Semantics’ in *Merriam-Webster.com dictionary* <https://www.merriam-webster.com/dictionary/semantics> accessed 4 January 2020",
   "Merriam-Webster, ‘Semantics’ in *Merriam-Webster.com dictionary* <https://www.merriam-webster.com/dictionary/semantics> accessed 4 January 2020."
  ]
 },
 "preprint": {
  "apa7": [
   "Vaswani, A. (2017). *Attention is all you need*. arXiv. https://doi.org/10.48550/arXiv.1706.03762",
   "(Vaswani, 2017)"
  ],
  "mla9": [
   "Vaswani, Ashish. “Attention Is All You Need.” *arXiv*, 2017, https://doi.org/10.48550/arXiv.1706.03762.",
   "(Vaswani)"
  ],
  "chicago17-notes": [
   "Vaswani, Ashish. “Attention Is All You Need.” arXiv preprint, 1706.03762, 2017. https://doi.org/10.48550/arXiv.1706.03762.",
   "Ashish Vaswani, “Attention Is All You Need,” arXiv preprint, 1706.03762, 2017, https://doi.org/10.48550/arXiv.1706.03762."
  ],
  "chicago17-author-date": [
   "Vaswani, Ashish. 2017. “Attention Is All You Need.” arXiv preprint, 1706.03762. https://doi.org/10.48550/arXiv.1706.03762.",
   "(Vaswani 2017)"
  ],
  "harvard": [
   "Vaswani, A. (2017) ‘Attention is all you need’. *arXiv*. [Preprint]. Available at: https://doi.org/10.48550/arXiv.1706.03762.",
   "(Vaswani, 2017)"
  ],
  "ieee": [
   "A. Vaswani, “Attention is all you need,” arXiv, Rep. 1706.03762, 2017, doi: 10.48550/arXiv.1706.03762.",
   "[1]"
  ],
  "ama11": [
   "Vaswani A. Attention is all you need. arXiv. Preprint posted online 2017. doi:10.48550/arXiv.1706.03762",
   "^1"
  ],
  "vancouver": [
   "Vaswani A. Attention is all you need [preprint]. arXiv; 2017. doi: 10.48550/arXiv.1706.03762",
   "(1)"
  ],
  "oscola4": [
   "Vaswani A, ‘Attention Is All You Need’ (*arXiv*, 2017) <https://doi.org/10.48550/arXiv.1706.03762>",
   "Ashish Vaswani, ‘Attention Is All You Need’ (*arXiv*, 2017) <https://doi.org/10.48550/arXiv.1706.03762>."
  ]
 },
 "blog": {
  "apa7": [
   "Klymkowsky, M. (2018, September 15). Can we talk scientifically about free will? *Sci-Ed*. https://blogs.plos.org/scied/2018/09/15/free-will/",
   "(Klymkowsky, 2018)"
  ],
  "mla9": [
   "Klymkowsky, Mike. “Can We Talk Scientifically about Free Will?” *Sci-Ed*, 15 Sept. 2018, blogs.plos.org/scied/2018/09/15/free-will/.",
   "(Klymkowsky)"
  ],
  "chicago17-notes": [
   "Klymkowsky, Mike. “Can We Talk Scientifically about Free Will?” *Sci-Ed* (blog). September 15, 2018. https://blogs.plos.org/scied/2018/09/15/free-will/.",
   "Mike Klymkowsky, “Can We Talk Scientifically about Free Will?,” *Sci-Ed* (blog), September 15, 2018, https://blogs.plos.org/scied/2018/09/15/free-will/."
  ],
  "chicago17-author-date": [
   "Klymkowsky, Mike. 2018. “Can We Talk Scientifically about Free Will?” *Sci-Ed* (blog). September 15. https://blogs.plos.org/scied/2018/09/15/free-will/.",
   "(Klymkowsky 2018)"
  ],
  "harvard": [
   "Klymkowsky, M. (2018) ‘Can we talk scientifically about free will?’, *Sci-Ed*, 15 September. Available at: https://blogs.plos.org/scied/2018/09/15/free-will/.",
   "(Klymkowsky, 2018)"
  ],
  "ieee": [
   "M. Klymkowsky, “Can we talk scientifically about free will?” Sci-Ed, Sep. 15, 2018. [Online]. Available: https://blogs.plos.org/scied/2018/09/15/free-will/",
   "[1]"
  ],
  "ama11": [
   "Klymkowsky M. Can we talk scientifically about free will? Sci-Ed. Published September 15, 2018. https://blogs.plos.org/scied/2018/09/15/free-will/",
   "^1"
  ],
  "vancouver": [
   "Klymkowsky M. Can we talk scientifically about free will? [Internet]. Sci-Ed; 2018 Sep 15. Available from: https://blogs.plos.org/scied/2018/09/15/free-will/",
   "(1)"
  ],
  "oscola4": [
   "Klymkowsky M, ‘Can We Talk Scientifically about Free Will?’ (*Sci-Ed*, 15 September 2018) <https://blogs.plos.org/scied/2018/09/15/free-will/>",
   "Mike Klymkowsky, ‘Can We Talk Scientifically about Free Will?’ (*Sci-Ed*, 15 September 2018) <https://blogs.plos.org/scied/2018/09/15/free-will/>."
  ]
 },
 "post": {
  "apa7": [
   "NASA [@NASA]. (2021, February 18). *Our Perseverance rover landed on Mars today after a seven month journey through space and it is already sending back* [Post]. X. https://x.com/NASA/status/1",
   "(NASA, 2021)"
  ],
  "mla9": [
   "@NASA. “Our Perseverance rover landed on Mars today after a seven month journey through space and it is already sending back pictures of the crater.” *X*, 18 Feb. 2021, x.com/NASA/status/1.",
   "(NASA)"
  ],
  "chicago17-notes": [
   "NASA (@NASA). “Our Perseverance rover landed on Mars today after a seven month journey through space and it is already sending back pictures of the crater.” X, February 18, 2021. https://x.com/NASA/status/1.",
   "NASA (@NASA), “Our Perseverance rover landed on Mars today after a seven month journey through space and it is already sending back pictures of the crater,” X, February 18, 2021, https://x.com/NASA/status/1."
  ],
  "chicago17-author-date": [
   "NASA (@NASA). 2021. “Our Perseverance rover landed on Mars today after a seven month journey through space and it is already sending back pictures of the crater.” X, February 18. https://x.com/NASA/status/1.",
   "(NASA 2021)"
  ],
  "harvard": [
   "NASA (2021) ‘Our Perseverance rover landed on Mars today after a seven month journey through space and it is already sending back pictures of the crater’ [X] 18 February. Available at: https://x.com/NASA/status/1.",
   "(NASA, 2021)"
  ],
  "ieee": [
   "NASA, “Our Perseverance rover landed on Mars today after a seven month journey through space and it is already sending back pictures of the crater,” X, Feb. 18, 2021. [Online]. Available: https://x.com/NASA/status/1",
   "[1]"
  ],
  "ama11": [
   "NASA. Our Perseverance rover landed on Mars today after a seven month journey through space and it is already sending back pictures of the crater. X. Published February 18, 2021. https://x.com/NASA/status/1",
   "^1"
  ],
  "vancouver": [
   "NASA. Our Perseverance rover landed on Mars today after a seven month journey through space and it is already sending back pictures of the crater [Internet]. X; 2021 Feb 18. Available from: https://x.com/NASA/status/1",
   "(1)"
  ],
  "oscola4": [
   "NASA (@NASA), ‘Our Perseverance rover landed on Mars today after a seven month journey through space and it is already sending back pictures of the crater’ (*X*, 18 February 2021) <https://x.com/NASA/status/1>",
   "NASA (@NASA), ‘Our Perseverance rover landed on Mars today after a seven month journey through space and it is already sending back pictures of the crater’ (*X*, 18 February 2021) <https://x.com/NASA/status/1>."
  ]
 },
 "podcast": {
  "apa7": [
   "Glass, I. (Host). (2011, August 12). Amusement park (No. 443) [Audio podcast episode]. In *This American Life*. WBEZ Chicago. https://www.thisamericanlife.org/443/amusement-park",
   "(Glass, 2011)"
  ],
  "mla9": [
   "“Amusement Park.” *This American Life*, hosted by Ira Glass, episode 443, WBEZ Chicago, 12 Aug. 2011, www.thisamericanlife.org/443/amusement-park.",
   "(“Amusement Park”)"
  ],
  "chicago17-notes": [
   "Glass, Ira, host. “Amusement Park.” *This American Life*. Podcast audio, August 12, 2011. https://www.thisamericanlife.org/443/amusement-park.",
   "Ira Glass, host, “Amusement Park,” *This American Life*, podcast audio, August 12, 2011, https://www.thisamericanlife.org/443/amusement-park."
  ],
  "chicago17-author-date": [
   "Glass, Ira, host. 2011. “Amusement Park.” *This American Life*. Podcast audio, August 12. https://www.thisamericanlife.org/443/amusement-park.",
   "(Glass 2011)"
  ],
  "harvard": [
   "Glass, I. (2011) *This American Life: Amusement park* [Podcast]. 12 August. Available at: https://www.thisamericanlife.org/443/amusement-park.",
   "(Glass, 2011)"
  ],
  "ieee": [
   "I. Glass, “Amusement park,” This American Life, Aug. 12, 2011. [Online Video]. Available: https://www.thisamericanlife.org/443/amusement-park",
   "[1]"
  ],
  "ama11": [
   "Glass I. Amusement park. *This American Life*. Podcast audio. WBEZ Chicago. Published August 12, 2011. https://www.thisamericanlife.org/443/amusement-park",
   "^1"
  ],
  "vancouver": [
   "Glass I. Amusement park [podcast on the Internet]. WBEZ Chicago; 2011 Aug 12. Available from: https://www.thisamericanlife.org/443/amusement-park",
   "(1)"
  ],
  "oscola4": [
   "Glass I, ‘Amusement Park’ (*This American Life*, 12 August 2011) <https://www.thisamericanlife.org/443/amusement-park>",
   "Ira Glass, ‘Amusement Park’ (*This American Life*, 12 August 2011) <https://www.thisamericanlife.org/443/amusement-park>."
  ]
 },
 "film": {
  "apa7": [
   "Bigelow, K. (Director). (2008). *The hurt locker* [Film]. Voltage Pictures.",
   "(Bigelow, 2008)"
  ],
  "mla9": [
   "*The Hurt Locker*. Directed by Kathryn Bigelow, Voltage Pictures, 2008.",
   "(*The Hurt Locker*)"
  ],
  "chicago17-notes": [
   "*The Hurt Locker*. Directed by Kathryn Bigelow. Voltage Pictures, 2008.",
   "*The Hurt Locker*, directed by Kathryn Bigelow (Voltage Pictures, 2008)."
  ],
  "chicago17-author-date": [
   "Bigelow, Kathryn, dir. 2008. *The Hurt Locker*. Voltage Pictures.",
   "(Bigelow 2008)"
  ],
  "harvard": [
   "*The hurt locker* (2008) Directed by Kathryn Bigelow. [Feature film]. Voltage Pictures.",
   "(*The hurt locker*, 2008)"
  ],
  "ieee": [
   "K. Bigelow, “The hurt locker,” 2008.",
   "[1]"
  ],
  "ama11": [
   "Bigelow K. *The Hurt Locker*. Voltage Pictures; 2008.",
   "^1"
  ],
  "vancouver": [
   "Bigelow K. The hurt locker [motion picture]. Voltage Pictures; 2008.",
   "(1)"
  ],
  "oscola4": [
   "*The Hurt Locker* (dir Kathryn Bigelow, Voltage Pictures 2008)",
   "*The Hurt Locker* (dir Kathryn Bigelow, Voltage Pictures 2008)."
  ]
 },
 "tv": {
  "apa7": [
   "Oakley, B. (Writer), Weinstein, J. (Writer), & Kirkland, M. (Director). (1994, October 30). Treehouse of horror V (Season 6, Episode 6) [TV series episode]. In M. Groening (Executive Producer), *The Simpsons*. Fox.",
   "(Oakley & Weinstein, 1994)"
  ],
  "mla9": [
   "“Treehouse of Horror V.” *The Simpsons*, created by Matt Groening, season 6, episode 6, Fox, 30 Oct. 1994.",
   "(Oakley and Weinstein)"
  ],
  "chicago17-notes": [
   "Oakley, Bill, and Josh Weinstein. “Treehouse of Horror V.” *The Simpsons*. Season 6, episode 6. Directed by Mark Kirkland. Fox, October 30, 1994.",
   "“Treehouse of Horror V,” *The Simpsons*, season 6, episode 6, directed by Mark Kirkland, Fox, October 30, 1994."
  ],
  "chicago17-author-date": [
   "Oakley, Bill, and Josh Weinstein. 1994. “Treehouse of Horror V.” *The Simpsons*. Season 6, episode 6. Directed by Mark Kirkland. Fox, October 30.",
   "(Oakley and Weinstein 1994)"
  ],
  "harvard": [
   "‘Treehouse of horror V’ (1994) *The Simpsons*, Series 6, episode 6. Fox, 30 October.",
   "(‘Treehouse of horror V’, 1994)"
  ],
  "ieee": [
   "B. Oakley and J. Weinstein, “Treehouse of horror V,” The Simpsons, Oct. 30, 1994.",
   "[1]"
  ],
  "ama11": [
   "Oakley B, Weinstein J. Treehouse of horror V. *The Simpsons*. Season 6, episode 6. Fox; October 30, 1994.",
   "^1"
  ],
  "vancouver": [
   "Oakley B, Weinstein J. Treehouse of horror V [television broadcast]. The Simpsons. Fox; 1994 Oct 30.",
   "(1)"
  ],
  "oscola4": [
   "Oakley B and Weinstein J, ‘Treehouse of Horror V’, *The Simpsons* (Fox, 30 October 1994)",
   "Bill Oakley and Josh Weinstein, ‘Treehouse of Horror V’, *The Simpsons* (Fox, 30 October 1994)."
  ]
 },
 "case1": {
  "apa7": [
   "Corr v IBC Vehicles Ltd, [2008] UKHL 13, [2008] 1 AC 884.",
   "(*Corr v IBC Vehicles Ltd*, 2008)"
  ],
  "mla9": [
   "*Corr v IBC Vehicles Ltd*. 1 AC 884. 2008.",
   "(*Corr v IBC Vehicles Ltd*)"
  ],
  "chicago17-notes": [
   "Corr v IBC Vehicles Ltd, [2008] UKHL 13, [2008] 1 AC 884.",
   "*Corr v IBC Vehicles Ltd*, [2008] UKHL 13, [2008] 1 AC 884."
  ],
  "chicago17-author-date": [
   "Corr v IBC Vehicles Ltd, [2008] UKHL 13, [2008] 1 AC 884.",
   "(*Corr v IBC Vehicles Ltd* 2008)"
  ],
  "harvard": [
   "*Corr v IBC Vehicles Ltd* [2008] UKHL 13, [2008] 1 AC 884.",
   "(*Corr v IBC Vehicles Ltd*, 2008)"
  ],
  "ieee": [
   "Corr v IBC Vehicles Ltd, [2008] UKHL 13, [2008] 1 AC 884.",
   "[1]"
  ],
  "ama11": [
   "Corr v IBC Vehicles Ltd, [2008] UKHL 13, [2008] 1 AC 884.",
   "^1"
  ],
  "vancouver": [
   "Corr v IBC Vehicles Ltd, [2008] UKHL 13, [2008] 1 AC 884.",
   "(1)"
  ],
  "oscola4": [
   "Corr v IBC Vehicles Ltd [2008] UKHL 13, [2008] 1 AC 884",
   "*Corr v IBC Vehicles Ltd* [2008] UKHL 13, [2008] 1 AC 884."
  ]
 },
 "act": {
  "apa7": [
   "Human Rights Act 1998, c. 42, s 15(1)(b) (1998). https://www.legislation.gov.uk/ukpga/1998/42",
   "(Human Rights Act, 1998)"
  ],
  "mla9": [
   "Human Rights Act 1998. c. 42, s 15(1)(b). www.legislation.gov.uk/ukpga/1998/42.",
   "(Human Rights Act)"
  ],
  "chicago17-notes": [
   "Human Rights Act 1998, c. 42, s 15(1)(b) (1998).",
   "Human Rights Act 1998, c. 42, s 15(1)(b) (1998)."
  ],
  "chicago17-author-date": [
   "Human Rights Act 1998, c. 42, s 15(1)(b) (1998).",
   "(Human Rights Act 1998)"
  ],
  "harvard": [
   "Human Rights Act 1998, c. 42, s 15(1)(b). Available at: https://www.legislation.gov.uk/ukpga/1998/42 (Accessed: 5 January 2024).",
   "(Human Rights Act, 1998)"
  ],
  "ieee": [
   "Human Rights Act 1998, c. 42, s 15(1)(b) (1998).",
   "[1]"
  ],
  "ama11": [
   "Human Rights Act 1998, c. 42, s 15(1)(b) (1998).",
   "^1"
  ],
  "vancouver": [
   "Human Rights Act 1998, c. 42, s 15(1)(b) (1998).",
   "(1)"
  ],
  "oscola4": [
   "Human Rights Act 1998, s 15(1)(b)",
   "Human Rights Act 1998, s 15(1)(b)."
  ]
 },
 "ai": {
  "apa7": [
   "OpenAI. (2023). *ChatGPT* (Mar 14 version) [Large language model]. https://chat.openai.com/chat",
   "(OpenAI, 2023)"
  ],
  "mla9": [
   "*ChatGPT*, Mar 14 version, OpenAI, 14 Mar. 2023, chat.openai.com/chat.",
   "(OpenAI)"
  ],
  "chicago17-notes": [
   "OpenAI. *ChatGPT*. Mar 14 version. March 14, 2023. https://chat.openai.com/chat.",
   "Text generated by ChatGPT, OpenAI, March 14, 2023, https://chat.openai.com/chat."
  ],
  "chicago17-author-date": [
   "OpenAI. 2023. *ChatGPT*. Mar 14 version. March 14. https://chat.openai.com/chat.",
   "(OpenAI 2023)"
  ],
  "harvard": [
   "OpenAI (2023) *ChatGPT* (Mar 14 version) [Large language model]. Available at: https://chat.openai.com/chat.",
   "(OpenAI, 2023)"
  ],
  "ieee": [
   "OpenAI, “ChatGPT,” OpenAI, Mar. 2023. [Online]. Available: https://chat.openai.com/chat",
   "[1]"
  ],
  "ama11": [
   "OpenAI. *ChatGPT*. Mar 14 version. OpenAI; 2023. https://chat.openai.com/chat",
   "^1"
  ],
  "vancouver": [
   "OpenAI. ChatGPT [computer program on the Internet]. Mar 14 version. OpenAI; 2023 Mar 14. Available from: https://chat.openai.com/chat",
   "(1)"
  ],
  "oscola4": [
   "OpenAI, *ChatGPT* (Mar 14 version, OpenAI 2023) <https://chat.openai.com/chat>",
   "OpenAI, *ChatGPT* (Mar 14 version, OpenAI 2023) <https://chat.openai.com/chat>."
  ]
 },
 "dataset": {
  "apa7": [
   "Pew Research Center. (2018). *American trends panel wave 26* (Version 2) [Data set]. https://doi.org/10.5555/pew.26",
   "(Pew Research Center, 2018)"
  ],
  "mla9": [
   "Pew Research Center. *American Trends Panel Wave 26*. Version 2, Pew Research Center, 2018, https://doi.org/10.5555/pew.26.",
   "(Pew Research Center)"
  ],
  "chicago17-notes": [
   "Pew Research Center. *American Trends Panel Wave 26*. Version 2. Data set. 2018. https://doi.org/10.5555/pew.26.",
   "Pew Research Center, *American Trends Panel Wave 26*, Version 2 (Pew Research Center, 2018), https://doi.org/10.5555/pew.26."
  ],
  "chicago17-author-date": [
   "Pew Research Center. 2018. *American Trends Panel Wave 26*. Version 2. Data set. https://doi.org/10.5555/pew.26.",
   "(Pew Research Center 2018)"
  ],
  "harvard": [
   "Pew Research Center (2018) *American trends panel wave 26* (Version 2) [Data set]. Available at: https://doi.org/10.5555/pew.26.",
   "(Pew Research Center, 2018)"
  ],
  "ieee": [
   "Pew Research Center, “American trends panel wave 26,” Pew Research Center, 2018, doi: 10.5555/pew.26.",
   "[1]"
  ],
  "ama11": [
   "Pew Research Center. *American Trends Panel Wave 26*. Version 2. Pew Research Center; 2018. doi:10.5555/pew.26",
   "^1"
  ],
  "vancouver": [
   "Pew Research Center. American trends panel wave 26 [dataset]. Version 2. Pew Research Center; 2018. doi: 10.5555/pew.26",
   "(1)"
  ],
  "oscola4": [
   "Pew Research Center, *American Trends Panel Wave 26* (Version 2, Pew Research Center 2018) <https://doi.org/10.5555/pew.26>",
   "Pew Research Center, *American Trends Panel Wave 26* (Version 2, Pew Research Center 2018) <https://doi.org/10.5555/pew.26>."
  ]
 },
 "pres": {
  "apa7": [
   "Evans, A. C., Jr. (2019, August 8). *Gun violence: An event on the power of community* [Conference presentation]. APA 2019 Convention, Chicago, IL, United States.",
   "(Evans, 2019)"
  ],
  "mla9": [
   "Evans, Arthur C., Jr. “Gun Violence: An Event on the Power of Community.” APA 2019 Convention, 8 Aug. 2019, Chicago, IL, United States. Conference presentation.",
   "(Evans)"
  ],
  "chicago17-notes": [
   "Evans, Arthur C., Jr. “Gun Violence: An Event on the Power of Community.” Presented at APA 2019 Convention, Chicago, IL, United States, August 8, 2019.",
   "Arthur C. Evans Jr., “Gun Violence: An Event on the Power of Community” (paper presented at APA 2019 Convention, Chicago, IL, United States, August 8, 2019)."
  ],
  "chicago17-author-date": [
   "Evans, Arthur C., Jr. 2019. “Gun Violence: An Event on the Power of Community.” Presented at APA 2019 Convention, Chicago, IL, United States, August 8.",
   "(Evans 2019)"
  ],
  "harvard": [
   "Evans, A.C., Jr. (2019) ‘Gun violence: An event on the power of community’, *APA 2019 Convention*, Chicago, IL, United States, 8 August.",
   "(Evans, 2019)"
  ],
  "ieee": [
   "A. C. Evans, Jr., “Gun violence: An event on the power of community,” in *APA 2019 Convention*, Chicago, IL, United States, Aug. 2019.",
   "[1]"
  ],
  "ama11": [
   "Evans AC Jr. Gun violence: an event on the power of community. Presented at: APA 2019 Convention; August 8, 2019; Chicago, IL, United States.",
   "^1"
  ],
  "vancouver": [
   "Evans AC Jr. Gun violence: an event on the power of community [conference presentation]. Presented at: APA 2019 Convention; 2019 Aug 8; Chicago, IL, United States.",
   "(1)"
  ],
  "oscola4": [
   "Evans AC, ‘Gun Violence: An Event on the Power of Community’ (APA 2019 Convention, Chicago, IL, United States, 8 August 2019)",
   "Arthur C Evans Jr, ‘Gun Violence: An Event on the Power of Community’ (APA 2019 Convention, Chicago, IL, United States, 8 August 2019)."
  ]
 },
 "art": {
  "apa7": [
   "van Gogh, V. (1889). *The starry night* [Painting]. Museum of Modern Art, New York, NY, United States.",
   "(van Gogh, 1889)"
  ],
  "mla9": [
   "van Gogh, Vincent. *The Starry Night*. 1889, Museum of Modern Art, New York, NY, United States.",
   "(van Gogh)"
  ],
  "chicago17-notes": [
   "van Gogh, Vincent. *The Starry Night*. 1889. Painting. Museum of Modern Art, New York, NY, United States.",
   "Vincent van Gogh, *The Starry Night*, 1889, Painting, Museum of Modern Art, New York, NY, United States."
  ],
  "chicago17-author-date": [
   "van Gogh, Vincent. 1889. *The Starry Night*. Painting. Museum of Modern Art, New York, NY, United States.",
   "(van Gogh 1889)"
  ],
  "harvard": [
   "van Gogh, V. (1889) *The starry night* [Painting]. Museum of Modern Art, New York, NY, United States.",
   "(van Gogh, 1889)"
  ],
  "ieee": [
   "V. van Gogh, *The Starry Night*. Museum of Modern Art, New York, NY, United States, 1889.",
   "[1]"
  ],
  "ama11": [
   "van Gogh V. *The Starry Night*. 1889. Painting. Museum of Modern Art, New York, NY, United States.",
   "^1"
  ],
  "vancouver": [
   "van Gogh V. The starry night [painting]. Museum of Modern Art, New York, NY, United States; 1889.",
   "(1)"
  ],
  "oscola4": [
   "van Gogh V, *The Starry Night* (1889, Museum of Modern Art, New York, NY, United States)",
   "Vincent van Gogh, *The Starry Night* (1889, Museum of Modern Art, New York, NY, United States)."
  ]
 },
 "interview": {
  "apa7": [
   "Morrison, T. (1993, May 7). Toni Morrison on her novels. *Charlie Rose*.",
   "(Morrison, 1993)"
  ],
  "mla9": [
   "Morrison, Toni. “Toni Morrison on Her Novels.” Interview by Charlie Rose. *Charlie Rose*, 7 May 1993.",
   "(Morrison)"
  ],
  "chicago17-notes": [
   "Morrison, Toni. “Toni Morrison on Her Novels.” Interview by Charlie Rose. *Charlie Rose*, May 7, 1993.",
   "Toni Morrison, “Toni Morrison on Her Novels,” interview by Charlie Rose, *Charlie Rose*, May 7, 1993."
  ],
  "chicago17-author-date": [
   "Morrison, Toni. 1993. “Toni Morrison on Her Novels.” Interview by Charlie Rose. *Charlie Rose*, May 7.",
   "(Morrison 1993)"
  ],
  "harvard": [
   "Morrison, T. (1993) ‘Toni Morrison on her novels’. Interview with Toni Morrison. Interviewed by Charlie Rose for *Charlie Rose*, 7 May.",
   "(Morrison, 1993)"
  ],
  "ieee": [
   "T. Morrison, “Toni Morrison on her novels,” *Charlie Rose*, May 1993.",
   "[1]"
  ],
  "ama11": [
   "Morrison T. Toni Morrison on her novels. Charlie Rose. Published May 7, 1993.",
   "^1"
  ],
  "vancouver": [
   "Morrison T. Toni Morrison on her novels [interview]. Charlie Rose; 1993 May 7.",
   "(1)"
  ],
  "oscola4": [
   "Interview with Toni Morrison, ‘Toni Morrison on Her Novels’ (Charlie Rose, 7 May 1993)",
   "Interview with Toni Morrison, ‘Toni Morrison on Her Novels’ (Charlie Rose, 7 May 1993)."
  ]
 }
};
