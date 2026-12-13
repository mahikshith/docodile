// References as people really paste them: Google Scholar's "Cite" box, publishers' reference lists, style guides'
// own examples, older editions of the styles. Each has the fields a careful reader would pull out by hand.
// `want` keys: first (first author's family name), authors (how many are named; leave out when the line says et al.),
// year, title, container, volume, issue, page (first page), doi, url, publisher, type (article | part | whole | web).
// Used by scripts/cite-bench/real.mjs. Nothing here is copied from a style manual: the works are real, the lines are typed.
export const REFS = [
  // ---- Google Scholar, APA ----
  { from: 'scholar-apa', text: 'Vaswani, A., Shazeer, N., Parmar, N., Uszkoreit, J., Jones, L., Gomez, A. N., ... & Polosukhin, I. (2017). Attention is all you need. Advances in neural information processing systems, 30.',
    want: { first: 'Vaswani', year: 2017, title: 'Attention is all you need', container: 'Advances in neural information processing systems', volume: '30' } },
  { from: 'scholar-apa', text: 'Kahneman, D., & Tversky, A. (1979). Prospect theory: An analysis of decision under risk. Econometrica, 47(2), 263-291.',
    want: { first: 'Kahneman', authors: 2, year: 1979, title: 'Prospect theory: An analysis of decision under risk', container: 'Econometrica', volume: '47', issue: '2', page: '263', type: 'article' } },
  { from: 'scholar-apa', text: 'Braun, V., & Clarke, V. (2006). Using thematic analysis in psychology. Qualitative research in psychology, 3(2), 77-101.',
    want: { first: 'Braun', authors: 2, year: 2006, title: 'Using thematic analysis in psychology', container: 'Qualitative research in psychology', volume: '3', issue: '2', page: '77', type: 'article' } },
  { from: 'scholar-apa', text: 'Kuhn, T. S. (1997). The structure of scientific revolutions (Vol. 962). Chicago: University of Chicago press.',
    want: { first: 'Kuhn', authors: 1, year: 1997, title: 'The structure of scientific revolutions', publisher: 'University of Chicago press', type: 'whole' } },
  { from: 'scholar-apa', text: 'He, K., Zhang, X., Ren, S., & Sun, J. (2016). Deep residual learning for image recognition. In Proceedings of the IEEE conference on computer vision and pattern recognition (pp. 770-778).',
    want: { first: 'He', authors: 4, year: 2016, title: 'Deep residual learning for image recognition', container: 'Proceedings of the IEEE conference on computer vision and pattern recognition', page: '770', type: 'part' } },
  { from: 'scholar-apa', text: 'Bandura, A. (1977). Self-efficacy: toward a unifying theory of behavioral change. Psychological review, 84(2), 191.',
    want: { first: 'Bandura', authors: 1, year: 1977, title: 'Self-efficacy: toward a unifying theory of behavioral change', container: 'Psychological review', volume: '84', issue: '2', page: '191', type: 'article' } },
  { from: 'scholar-apa', text: 'Kingma, D. P., & Ba, J. (2014). Adam: A method for stochastic optimization. arXiv preprint arXiv:1412.6980.',
    want: { first: 'Kingma', authors: 2, year: 2014, title: 'Adam: A method for stochastic optimization' } },
  // ---- Google Scholar, MLA ----
  { from: 'scholar-mla', text: 'Vaswani, Ashish, et al. "Attention is all you need." Advances in neural information processing systems 30 (2017).',
    want: { first: 'Vaswani', year: 2017, title: 'Attention is all you need', container: 'Advances in neural information processing systems', volume: '30' } },
  { from: 'scholar-mla', text: 'Kahneman, Daniel, and Amos Tversky. "Prospect theory: An analysis of decision under risk." Econometrica 47.2 (1979): 263-291.',
    want: { first: 'Kahneman', authors: 2, year: 1979, title: 'Prospect theory: An analysis of decision under risk', container: 'Econometrica', volume: '47', issue: '2', page: '263', type: 'article' } },
  { from: 'scholar-mla', text: 'Kuhn, Thomas S. The structure of scientific revolutions. Vol. 962. Chicago: University of Chicago press, 1997.',
    want: { first: 'Kuhn', authors: 1, year: 1997, title: 'The structure of scientific revolutions', type: 'whole' } },
  { from: 'scholar-mla', text: 'LeCun, Yann, Yoshua Bengio, and Geoffrey Hinton. "Deep learning." nature 521.7553 (2015): 436-444.',
    want: { first: 'LeCun', authors: 3, year: 2015, title: 'Deep learning', container: 'nature', volume: '521', issue: '7553', page: '436', type: 'article' } },
  // ---- Google Scholar, Chicago ----
  { from: 'scholar-chicago', text: 'Vaswani, Ashish, Noam Shazeer, Niki Parmar, Jakob Uszkoreit, Llion Jones, Aidan N. Gomez, Łukasz Kaiser, and Illia Polosukhin. "Attention is all you need." Advances in neural information processing systems 30 (2017).',
    want: { first: 'Vaswani', authors: 8, year: 2017, title: 'Attention is all you need', volume: '30' } },
  { from: 'scholar-chicago', text: 'Braun, Virginia, and Victoria Clarke. "Using thematic analysis in psychology." Qualitative research in psychology 3, no. 2 (2006): 77-101.',
    want: { first: 'Braun', authors: 2, year: 2006, title: 'Using thematic analysis in psychology', container: 'Qualitative research in psychology', volume: '3', issue: '2', page: '77', type: 'article' } },
  { from: 'scholar-chicago', text: 'Putnam, Robert D. Bowling alone: The collapse and revival of American community. Simon and schuster, 2000.',
    want: { first: 'Putnam', authors: 1, year: 2000, title: 'Bowling alone: The collapse and revival of American community', publisher: 'Simon and schuster', type: 'whole' } },
  // ---- Google Scholar, Harvard ----
  { from: 'scholar-harvard', text: 'Vaswani, A., Shazeer, N., Parmar, N., Uszkoreit, J., Jones, L., Gomez, A.N., Kaiser, Ł. and Polosukhin, I., 2017. Attention is all you need. Advances in neural information processing systems, 30.',
    want: { first: 'Vaswani', authors: 8, year: 2017, title: 'Attention is all you need', container: 'Advances in neural information processing systems', volume: '30' } },
  { from: 'scholar-harvard', text: 'Kahneman, D. and Tversky, A., 1979. Prospect theory: An analysis of decision under risk. Econometrica, 47(2), pp.263-291.',
    want: { first: 'Kahneman', authors: 2, year: 1979, title: 'Prospect theory: An analysis of decision under risk', container: 'Econometrica', volume: '47', issue: '2', page: '263', type: 'article' } },
  { from: 'scholar-harvard', text: 'Putnam, R.D., 2000. Bowling alone: The collapse and revival of American community. Simon and schuster.',
    want: { first: 'Putnam', authors: 1, year: 2000, title: 'Bowling alone: The collapse and revival of American community', publisher: 'Simon and schuster', type: 'whole' } },
  // ---- Google Scholar, Vancouver ----
  { from: 'scholar-vancouver', text: 'Vaswani A, Shazeer N, Parmar N, Uszkoreit J, Jones L, Gomez AN, Kaiser Ł, Polosukhin I. Attention is all you need. Advances in neural information processing systems. 2017;30.',
    want: { first: 'Vaswani', authors: 8, year: 2017, title: 'Attention is all you need', container: 'Advances in neural information processing systems', volume: '30' } },
  { from: 'scholar-vancouver', text: 'Braun V, Clarke V. Using thematic analysis in psychology. Qualitative research in psychology. 2006 Jan 1;3(2):77-101.',
    want: { first: 'Braun', authors: 2, year: 2006, title: 'Using thematic analysis in psychology', container: 'Qualitative research in psychology', volume: '3', issue: '2', page: '77', type: 'article' } },
  { from: 'scholar-vancouver', text: 'Kuhn TS. The structure of scientific revolutions. Chicago: University of Chicago press; 1997 Jan.',
    want: { first: 'Kuhn', authors: 1, year: 1997, title: 'The structure of scientific revolutions', publisher: 'University of Chicago press', type: 'whole' } },

  // ---- APA 7 as style guides show it ----
  { from: 'apa7', text: 'Grady, J. S., Her, M., Moreno, G., Perez, C., & Yelinek, J. (2019). Emotions in storybooks: A comparison of storybooks that represent ethnic and racial groups in the United States. Psychology of Popular Media Culture, 8(3), 207–217. https://doi.org/10.1037/ppm0000185',
    want: { first: 'Grady', authors: 5, year: 2019, title: 'Emotions in storybooks: A comparison of storybooks that represent ethnic and racial groups in the United States', container: 'Psychology of Popular Media Culture', volume: '8', issue: '3', page: '207', doi: '10.1037/ppm0000185', type: 'article' } },
  { from: 'apa7', text: 'Jerrentrup, A., Mueller, T., Glowalla, U., Herder, M., Henrichs, N., Neubauer, A., & Schaefer, J. R. (2018). Teaching medicine with the help of “Dr. House.” PLoS ONE, 13(3), Article e0193972. https://doi.org/10.1371/journal.pone.0193972',
    want: { first: 'Jerrentrup', authors: 7, year: 2018, title: 'Teaching medicine with the help of “Dr. House.”', container: 'PLoS ONE', volume: '13', issue: '3', page: 'e0193972', doi: '10.1371/journal.pone.0193972', type: 'article' } },
  { from: 'apa7', text: 'Sapolsky, R. M. (2017). Behave: The biology of humans at our best and worst. Penguin Books.',
    want: { first: 'Sapolsky', authors: 1, year: 2017, title: 'Behave: The biology of humans at our best and worst', publisher: 'Penguin Books', type: 'whole' } },
  { from: 'apa7', text: 'Aron, L., Botella, M., & Lubart, T. (2019). Culinary arts: Talent and their development. In R. F. Subotnik, P. Olszewski-Kubilius, & F. C. Worrell (Eds.), The psychology of high performance: Developing human potential into domain-specific talent (pp. 345–359). American Psychological Association. https://doi.org/10.1037/0000120-016',
    want: { first: 'Aron', authors: 3, year: 2019, title: 'Culinary arts: Talent and their development', container: 'The psychology of high performance: Developing human potential into domain-specific talent', page: '345', publisher: 'American Psychological Association', doi: '10.1037/0000120-016', type: 'part' } },
  { from: 'apa7', text: 'World Health Organization. (2018, May 24). The top 10 causes of death. https://www.who.int/news-room/fact-sheets/detail/the-top-10-causes-of-death',
    want: { first: 'World Health Organization', authors: 1, year: 2018, title: 'The top 10 causes of death', url: 'https://www.who.int/news-room/fact-sheets/detail/the-top-10-causes-of-death', type: 'web' } },
  { from: 'apa7', text: 'Carey, B. (2019, March 22). Can we get better at forgetting? The New York Times. https://www.nytimes.com/2019/03/22/health/memory-forgetting-psychology.html',
    want: { first: 'Carey', authors: 1, year: 2019, title: 'Can we get better at forgetting?', container: 'The New York Times', type: 'article' } },
  { from: 'apa7', text: 'Harris, L. (2014). Instructional leadership perceptions and practices of elementary school leaders [Unpublished doctoral dissertation]. University of Virginia.',
    want: { first: 'Harris', authors: 1, year: 2014, title: 'Instructional leadership perceptions and practices of elementary school leaders', publisher: 'University of Virginia', type: 'whole' } },
  { from: 'apa7', text: 'National Cancer Institute. (2019). Taking time: Support for people with cancer (NIH Publication No. 18-2059). U.S. Department of Health and Human Services, National Institutes of Health. https://www.cancer.gov/publications/patient-education/takingtime.pdf',
    want: { first: 'National Cancer Institute', authors: 1, year: 2019, title: 'Taking time: Support for people with cancer', type: 'whole' } },
  { from: 'apa7', text: 'Bologna, C. (n.d.). What happens to your mind and body when you feel homesick? HuffPost. Retrieved June 28, 2019, from https://www.huffpost.com/entry/what-happens-mind-body-homesick_l_5cb9f7eae4b06605e3eedb5c',
    want: { first: 'Bologna', authors: 1, title: 'What happens to your mind and body when you feel homesick?', type: 'web' } },
  // ---- APA 6 (older papers) ----
  { from: 'apa6', text: 'Herbst-Damm, K. L., & Kulik, J. A. (2005). Volunteer support, marital status, and the survival times of terminally ill patients. Health Psychology, 24, 225-229. doi:10.1037/0278-6133.24.2.225',
    want: { first: 'Herbst-Damm', authors: 2, year: 2005, title: 'Volunteer support, marital status, and the survival times of terminally ill patients', container: 'Health Psychology', volume: '24', page: '225', doi: '10.1037/0278-6133.24.2.225', type: 'article' } },
  { from: 'apa6', text: 'Shotton, M. A. (1989). Computer addiction? A study of computer dependency. London, England: Taylor & Francis.',
    want: { first: 'Shotton', authors: 1, year: 1989, title: 'Computer addiction? A study of computer dependency', publisher: 'Taylor & Francis', type: 'whole' } },
  { from: 'apa6', text: 'Sillick, T. J., & Schutte, N. S. (2006). Emotional intelligence and self-esteem mediate between perceived early parental love and adult happiness. E-Journal of Applied Psychology, 2(2), 38-48. Retrieved from http://ojs.lib.swin.edu.au/index.php/ejap',
    want: { first: 'Sillick', authors: 2, year: 2006, title: 'Emotional intelligence and self-esteem mediate between perceived early parental love and adult happiness', container: 'E-Journal of Applied Psychology', volume: '2', issue: '2', page: '38', url: 'http://ojs.lib.swin.edu.au/index.php/ejap', type: 'article' } },
  // ---- MLA 9 / 8 ----
  { from: 'mla9', text: 'Lorensen, Jutta. “Between Image and Word, Color, and Time: Jacob Lawrence’s The Migration Series.” African American Review, vol. 40, no. 3, 2006, pp. 571–86.',
    want: { first: 'Lorensen', authors: 1, year: 2006, title: 'Between Image and Word, Color, and Time: Jacob Lawrence’s The Migration Series', container: 'African American Review', volume: '40', issue: '3', page: '571', type: 'article' } },
  { from: 'mla9', text: 'Gleick, James. Chaos: Making a New Science. Penguin, 1987.',
    want: { first: 'Gleick', authors: 1, year: 1987, title: 'Chaos: Making a New Science', publisher: 'Penguin', type: 'whole' } },
  { from: 'mla9', text: 'Gillespie, Paula, and Neal Lerner. The Allyn and Bacon Guide to Peer Tutoring. Allyn and Bacon, 2000.',
    want: { first: 'Gillespie', authors: 2, year: 2000, title: 'The Allyn and Bacon Guide to Peer Tutoring', publisher: 'Allyn and Bacon', type: 'whole' } },
  { from: 'mla9', text: 'Harris, Muriel. “Talk to Me: Engaging Reluctant Writers.” A Tutor’s Guide: Helping Writers One to One, edited by Ben Rafoth, Heinemann, 2000, pp. 24–34.',
    want: { first: 'Harris', authors: 1, year: 2000, title: 'Talk to Me: Engaging Reluctant Writers', container: 'A Tutor’s Guide: Helping Writers One to One', page: '24', publisher: 'Heinemann', type: 'part' } },
  { from: 'mla9', text: 'Wysocki, Anne Frances, et al. Writing New Media: Theory and Applications for Expanding the Teaching of Composition. Utah State UP, 2004.',
    want: { first: 'Wysocki', year: 2004, title: 'Writing New Media: Theory and Applications for Expanding the Teaching of Composition', publisher: 'Utah State UP', type: 'whole' } },
  { from: 'mla9', text: 'Lundman, Susan. “How to Make Vegetarian Chili.” eHow, www.ehow.com/how_10727_make-vegetarian-chili.html. Accessed 6 July 2015.',
    want: { first: 'Lundman', authors: 1, title: 'How to Make Vegetarian Chili', container: 'eHow', type: 'web' } },
  { from: 'mla9', text: 'Dolby, Nadine. “Research in Youth Culture and Policy: Current Conditions and Future Directions.” Social Work and Society: The International Online-Only Journal, vol. 6, no. 2, 2008, www.socwork.net/sws/article/view/60/362. Accessed 20 May 2009.',
    want: { first: 'Dolby', authors: 1, year: 2008, title: 'Research in Youth Culture and Policy: Current Conditions and Future Directions', container: 'Social Work and Society: The International Online-Only Journal', volume: '6', issue: '2', type: 'article' } },
  { from: 'mla7', text: 'Bagchi, Alaknanda. "Conflicting Nationalisms: The Voice of the Subaltern in Mahasweta Devi\'s Bashai Tudu." Tulsa Studies in Women\'s Literature 15.1 (1996): 41-50. Print.',
    want: { first: 'Bagchi', authors: 1, year: 1996, title: 'Conflicting Nationalisms: The Voice of the Subaltern in Mahasweta Devi\'s Bashai Tudu', container: 'Tulsa Studies in Women\'s Literature', volume: '15', issue: '1', page: '41', type: 'article' } },
  // ---- Chicago 17 ----
  { from: 'chicago-bib', text: 'Grazer, Brian, and Charles Fishman. A Curious Mind: The Secret to a Bigger Life. New York: Simon & Schuster, 2015.',
    want: { first: 'Grazer', authors: 2, year: 2015, title: 'A Curious Mind: The Secret to a Bigger Life', publisher: 'Simon & Schuster', type: 'whole' } },
  { from: 'chicago-bib', text: 'Thoreau, Henry David. “Walking.” In The Making of the American Essay, edited by John D’Agata, 167–95. Minneapolis: Graywolf Press, 2016.',
    want: { first: 'Thoreau', authors: 1, year: 2016, title: 'Walking', container: 'The Making of the American Essay', page: '167', publisher: 'Graywolf Press', type: 'part' } },
  { from: 'chicago-bib', text: 'Satterfield, Susan. “Livy and the Pax Deum.” Classical Philology 111, no. 2 (April 2016): 165–76.',
    want: { first: 'Satterfield', authors: 1, year: 2016, title: 'Livy and the Pax Deum', container: 'Classical Philology', volume: '111', issue: '2', page: '165', type: 'article' } },
  { from: 'chicago-bib', text: 'LaSalle, Peter. “Conundrum: A Story about Reading.” New England Review 38, no. 1 (2017): 95–109. Project MUSE.',
    want: { first: 'LaSalle', authors: 1, year: 2017, title: 'Conundrum: A Story about Reading', container: 'New England Review', volume: '38', issue: '1', page: '95', type: 'article' } },
  { from: 'chicago-ad', text: 'Keng, Shao-Hsun, Chun-Hung Lin, and Peter F. Orazem. 2017. “Expanding College Access in Taiwan, 1978–2014: Effects on Graduate Quality and Income Inequality.” Journal of Human Capital 11 (1): 1–34. https://doi.org/10.1086/690235.',
    want: { first: 'Keng', authors: 3, year: 2017, title: 'Expanding College Access in Taiwan, 1978–2014: Effects on Graduate Quality and Income Inequality', container: 'Journal of Human Capital', volume: '11', issue: '1', page: '1', doi: '10.1086/690235', type: 'article' } },
  { from: 'chicago-ad', text: 'Smith, Zadie. 2016. Swing Time. New York: Penguin Press.',
    want: { first: 'Smith', authors: 1, year: 2016, title: 'Swing Time', publisher: 'Penguin Press', type: 'whole' } },
  { from: 'chicago-note', text: '1. Zadie Smith, Swing Time (New York: Penguin Press, 2016), 315–16.',
    want: { first: 'Smith', authors: 1, year: 2016, title: 'Swing Time', publisher: 'Penguin Press', type: 'whole' } },
  // ---- Harvard (Cite Them Right and friends) ----
  { from: 'harvard-ctr', text: 'Dobson, H. (2006) ‘Mister Sparkle meets the Yakuza: depictions of Japan in The Simpsons’, Journal of Popular Culture, 39(1), pp. 44–68. doi:10.1111/j.1540-5931.2006.00203.x',
    want: { first: 'Dobson', authors: 1, year: 2006, title: 'Mister Sparkle meets the Yakuza: depictions of Japan in The Simpsons', container: 'Journal of Popular Culture', volume: '39', issue: '1', page: '44', doi: '10.1111/j.1540-5931.2006.00203.x', type: 'article' } },
  { from: 'harvard-ctr', text: 'Bell, J. (2014) Doing your research project. 6th edn. Maidenhead: Open University Press.',
    want: { first: 'Bell', authors: 1, year: 2014, title: 'Doing your research project', publisher: 'Open University Press', type: 'whole' } },
  { from: 'harvard-ctr', text: 'Franklin, A.W. (2012) ‘Management of the problem’, in Smith, S.M. (ed.) The maltreatment of children. Lancaster: MTP, pp. 83–95.',
    want: { first: 'Franklin', authors: 1, year: 2012, title: 'Management of the problem', container: 'The maltreatment of children', page: '83', publisher: 'MTP', type: 'part' } },
  { from: 'harvard-ctr', text: 'Burton, P.A. (2012) Castles of Spain. Available at: http://www.castlesofspain.co.uk/ (Accessed: 14 October 2018).',
    want: { first: 'Burton', authors: 1, year: 2012, title: 'Castles of Spain', url: 'http://www.castlesofspain.co.uk/', type: 'web' } },
  { from: 'harvard-uk', text: 'Fishman, R., 2005. The rise and fall of suburbia. London: Chester Press.',
    want: { first: 'Fishman', authors: 1, year: 2005, title: 'The rise and fall of suburbia', publisher: 'Chester Press', type: 'whole' } },
  { from: 'harvard-au', text: 'Kozulin, A 1998, Psychological tools: a sociocultural approach to education, Harvard University Press, Cambridge, MA.',
    want: { first: 'Kozulin', authors: 1, year: 1998, title: 'Psychological tools: a sociocultural approach to education', type: 'whole' } },
  // ---- IEEE ----
  { from: 'ieee', text: '[1] K. He, X. Zhang, S. Ren, and J. Sun, "Deep residual learning for image recognition," in Proc. IEEE Conf. Comput. Vis. Pattern Recognit. (CVPR), Las Vegas, NV, USA, Jun. 2016, pp. 770–778.',
    want: { first: 'He', authors: 4, year: 2016, title: 'Deep residual learning for image recognition', page: '770', type: 'part' } },
  { from: 'ieee', text: '[2] J. U. Duncombe, "Infrared navigation—Part I: An assessment of feasibility," IEEE Trans. Electron Devices, vol. ED-11, no. 1, pp. 34–39, Jan. 1959, doi: 10.1109/TED.2016.2628402.',
    want: { first: 'Duncombe', authors: 1, year: 1959, title: 'Infrared navigation—Part I: An assessment of feasibility', container: 'IEEE Trans. Electron Devices', volume: 'ED-11', issue: '1', page: '34', doi: '10.1109/TED.2016.2628402', type: 'article' } },
  { from: 'ieee', text: '[3] B. Klaus and P. Horn, Robot Vision. Cambridge, MA, USA: MIT Press, 1986.',
    want: { first: 'Klaus', authors: 2, year: 1986, title: 'Robot Vision', publisher: 'MIT Press', type: 'whole' } },
  { from: 'ieee', text: '[4] L. Stein, “Random patterns,” in Computers and You, J. S. Brake, Ed. New York, NY, USA: Wiley, 1994, pp. 55–70.',
    want: { first: 'Stein', authors: 1, year: 1994, title: 'Random patterns', container: 'Computers and You', page: '55', type: 'part' } },
  { from: 'ieee', text: '[5] A. Krizhevsky, I. Sutskever, and G. E. Hinton, “ImageNet classification with deep convolutional neural networks,” Commun. ACM, vol. 60, no. 6, pp. 84–90, May 2017.',
    want: { first: 'Krizhevsky', authors: 3, year: 2017, title: 'ImageNet classification with deep convolutional neural networks', container: 'Commun. ACM', volume: '60', issue: '6', page: '84', type: 'article' } },
  // ---- Vancouver / NLM / AMA ----
  { from: 'vancouver', text: 'Halpern SD, Ubel PA, Caplan AL. Solid-organ transplantation in HIV-infected patients. N Engl J Med. 2002 Jul 25;347(4):284-7.',
    want: { first: 'Halpern', authors: 3, year: 2002, title: 'Solid-organ transplantation in HIV-infected patients', container: 'N Engl J Med', volume: '347', issue: '4', page: '284', type: 'article' } },
  { from: 'vancouver', text: '12. Rose ME, Huerbin MB, Melick J, Marion DW, Palmer AM, Schiding JK, et al. Regulation of interstitial excitatory amino acid concentrations after cortical contusion injury. Brain Res. 2002;935(1-2):40-6.',
    want: { first: 'Rose', year: 2002, title: 'Regulation of interstitial excitatory amino acid concentrations after cortical contusion injury', container: 'Brain Res', volume: '935', issue: '1-2', page: '40', type: 'article' } },
  { from: 'vancouver', text: 'Murray PR, Rosenthal KS, Kobayashi GS, Pfaller MA. Medical microbiology. 4th ed. St. Louis: Mosby; 2002.',
    want: { first: 'Murray', authors: 4, year: 2002, title: 'Medical microbiology', publisher: 'Mosby', type: 'whole' } },
  { from: 'vancouver', text: 'Meltzer PS, Kallioniemi A, Trent JM. Chromosome alterations in human solid tumors. In: Vogelstein B, Kinzler KW, editors. The genetic basis of human cancer. New York: McGraw-Hill; 2002. p. 93-113.',
    want: { first: 'Meltzer', authors: 3, year: 2002, title: 'Chromosome alterations in human solid tumors', container: 'The genetic basis of human cancer', page: '93', publisher: 'McGraw-Hill', type: 'part' } },
  { from: 'ama', text: 'Towfighi A, Markovic D, Ovbiagele B. Utilization of hormone therapy among postmenopausal women with stroke in the United States. Stroke. 2012;43(6):1588-1594. doi:10.1161/STROKEAHA.111.642991',
    want: { first: 'Towfighi', authors: 3, year: 2012, title: 'Utilization of hormone therapy among postmenopausal women with stroke in the United States', container: 'Stroke', volume: '43', issue: '6', page: '1588', doi: '10.1161/STROKEAHA.111.642991', type: 'article' } },
  { from: 'ama', text: 'Etzel RA, Balk SJ, eds. Pediatric Environmental Health. 3rd ed. American Academy of Pediatrics; 2011.',
    want: { year: 2011, title: 'Pediatric Environmental Health', publisher: 'American Academy of Pediatrics', type: 'whole' } },
  // ---- Publishers' house styles ----
  { from: 'nature', text: 'Watson, J. D. & Crick, F. H. C. Molecular structure of nucleic acids: a structure for deoxyribose nucleic acid. Nature 171, 737–738 (1953).',
    want: { first: 'Watson', authors: 2, year: 1953, title: 'Molecular structure of nucleic acids: a structure for deoxyribose nucleic acid', container: 'Nature', volume: '171', page: '737', type: 'article' } },
  { from: 'nature', text: '14. Jumper, J. et al. Highly accurate protein structure prediction with AlphaFold. Nature 596, 583–589 (2021).',
    want: { first: 'Jumper', year: 2021, title: 'Highly accurate protein structure prediction with AlphaFold', container: 'Nature', volume: '596', page: '583', type: 'article' } },
  { from: 'springer', text: 'Kahneman D, Tversky A (1979) Prospect theory: an analysis of decision under risk. Econometrica 47(2):263–291',
    want: { first: 'Kahneman', authors: 2, year: 1979, title: 'Prospect theory: an analysis of decision under risk', container: 'Econometrica', volume: '47', issue: '2', page: '263', type: 'article' } },
  { from: 'springer', text: 'Gamelin FX, Baquet G, Berthoin S, Thevenet D, Nourry C, Nottin S, Bosquet L (2009) Effect of high intensity intermittent training on heart rate variability in prepubescent children. Eur J Appl Physiol 105:731–738. https://doi.org/10.1007/s00421-008-0955-8',
    want: { first: 'Gamelin', authors: 7, year: 2009, title: 'Effect of high intensity intermittent training on heart rate variability in prepubescent children', container: 'Eur J Appl Physiol', volume: '105', page: '731', doi: '10.1007/s00421-008-0955-8', type: 'article' } },
  { from: 'elsevier', text: '[1] J. van der Geer, J.A.J. Hanraads, R.A. Lupton, The art of writing a scientific article, J. Sci. Commun. 163 (2010) 51–59.',
    want: { first: 'van der Geer', authors: 3, year: 2010, title: 'The art of writing a scientific article', container: 'J. Sci. Commun.', volume: '163', page: '51', type: 'article' } },
  { from: 'elsevier', text: '[2] W. Strunk Jr., E.B. White, The Elements of Style, fourth ed., Longman, New York, 2000.',
    want: { first: 'Strunk', authors: 2, year: 2000, title: 'The Elements of Style', type: 'whole' } },
  { from: 'acs', text: 'Foster, J. C.; Varlas, S.; Couturaud, B.; Coe, J.; O’Reilly, R. K. Getting into Shape: Reflections on a New Generation of Cylindrical Nanostructures’ Self-Assembly Using Polymer Building Blocks. J. Am. Chem. Soc. 2019, 141 (7), 2742−2753. https://doi.org/10.1021/jacs.8b08648.',
    want: { first: 'Foster', authors: 5, year: 2019, title: 'Getting into Shape: Reflections on a New Generation of Cylindrical Nanostructures’ Self-Assembly Using Polymer Building Blocks', container: 'J. Am. Chem. Soc.', volume: '141', issue: '7', page: '2742', doi: '10.1021/jacs.8b08648', type: 'article' } },
  { from: 'bibtex-plain', text: 'Donald E. Knuth. The Art of Computer Programming, Volume 1: Fundamental Algorithms. Addison-Wesley, Reading, MA, 3rd edition, 1997.',
    want: { first: 'Knuth', authors: 1, year: 1997, title: 'The Art of Computer Programming, Volume 1: Fundamental Algorithms', type: 'whole' } },
  { from: 'bibtex-plain', text: 'Leslie Lamport, Robert Shostak, and Marshall Pease. The Byzantine generals problem. ACM Transactions on Programming Languages and Systems, 4(3):382–401, 1982.',
    want: { first: 'Lamport', authors: 3, year: 1982, title: 'The Byzantine generals problem', container: 'ACM Transactions on Programming Languages and Systems', volume: '4', issue: '3', page: '382', type: 'article' } },
  { from: 'acm', text: 'Jeffrey Dean and Sanjay Ghemawat. 2008. MapReduce: simplified data processing on large clusters. Commun. ACM 51, 1 (January 2008), 107–113. https://doi.org/10.1145/1327452.1327492',
    want: { first: 'Dean', authors: 2, year: 2008, title: 'MapReduce: simplified data processing on large clusters', container: 'Commun. ACM', volume: '51', issue: '1', page: '107', doi: '10.1145/1327452.1327492', type: 'article' } },
  { from: 'plos', text: 'Ioannidis JPA. Why most published research findings are false. PLoS Med. 2005;2(8): e124. doi:10.1371/journal.pmed.0020124',
    want: { first: 'Ioannidis', authors: 1, year: 2005, title: 'Why most published research findings are false', container: 'PLoS Med', volume: '2', issue: '8', page: 'e124', doi: '10.1371/journal.pmed.0020124', type: 'article' } },

  // ---- Awkward names, groups, odd punctuation ----
  { from: 'apa7', text: 'de la Fuente, R., van der Berg, A. B., & O’Connor-Smith, J., Jr. (2020). Naming conventions across cultures. Journal of Onomastics, 12(4), 1–19.',
    want: { first: 'de la Fuente', authors: 3, year: 2020, title: 'Naming conventions across cultures', container: 'Journal of Onomastics', volume: '12', issue: '4', page: '1', type: 'article' } },
  { from: 'apa7', text: 'American Psychological Association. (2020). Publication manual of the American Psychological Association (7th ed.). https://doi.org/10.1037/0000165-000',
    want: { first: 'American Psychological Association', authors: 1, year: 2020, title: 'Publication manual of the American Psychological Association', doi: '10.1037/0000165-000', type: 'whole' } },
  { from: 'apa7', text: 'Zhang, Y., & Li, W. (in press). Reading without spaces: Eye movements in Chinese. Cognition.',
    want: { first: 'Zhang', authors: 2, title: 'Reading without spaces: Eye movements in Chinese', container: 'Cognition', type: 'article' } },
  { from: 'apa7', text: 'Müller, K.-H., Çelik, Ö., & Nguyễn, T. T. (2021). Über die Wirkung von Lärm: Eine Feldstudie. Zeitschrift für Lärmbekämpfung, 16(2), 45–52. https://doi.org/10.37544/1863-4672-2021-02-45',
    want: { first: 'Müller', authors: 3, year: 2021, title: 'Über die Wirkung von Lärm: Eine Feldstudie', container: 'Zeitschrift für Lärmbekämpfung', volume: '16', issue: '2', page: '45', doi: '10.37544/1863-4672-2021-02-45', type: 'article' } },
  { from: 'mla9', text: 'García Márquez, Gabriel. One Hundred Years of Solitude. Translated by Gregory Rabassa, Harper Perennial, 2006.',
    want: { first: 'García Márquez', authors: 1, year: 2006, title: 'One Hundred Years of Solitude', publisher: 'Harper Perennial', type: 'whole' } },
  { from: 'apa7', text: 'Smith, J. A. (2019). Is 3.5% enough? U.S. v. the rest, 1990-2010: A re-examination. Review of Odd Titles, 5, 10-20.',
    want: { first: 'Smith', authors: 1, year: 2019, title: 'Is 3.5% enough? U.S. v. the rest, 1990-2010: A re-examination', container: 'Review of Odd Titles', volume: '5', page: '10', type: 'article' } },
];

// A pasted list: what comes out of a PDF or a Word file. Lines are wrapped in the middle of entries, some entries
// are numbered, and page furniture sits between them. `want` is how many entries there are and each one's first author.
export const LISTS = [
  { name: 'wrapped, alphabetical, no numbers', want: ['Bandura', 'Braun', 'Kahneman', 'Kuhn'], text:
`References
Bandura, A. (1977). Self-efficacy: Toward a unifying theory of behavioral
change. Psychological Review, 84(2), 191–215.
Braun, V., & Clarke, V. (2006). Using thematic analysis in psychology.
Qualitative Research in Psychology, 3(2), 77–101.
https://doi.org/10.1191/1478088706qp063oa
Kahneman, D., & Tversky, A. (1979). Prospect theory: An analysis of decision
under risk. Econometrica, 47(2), 263–291.
Kuhn, T. S. (1962). The structure of scientific revolutions. University of
Chicago Press.` },
  { name: 'numbered in brackets, wrapped', want: ['He', 'Krizhevsky', 'Klaus'], text:
`REFERENCES
[1] K. He, X. Zhang, S. Ren, and J. Sun, "Deep residual learning for image
    recognition," in Proc. IEEE Conf. Comput. Vis. Pattern Recognit., 2016,
    pp. 770–778.
[2] A. Krizhevsky, I. Sutskever, and G. E. Hinton, "ImageNet classification
    with deep convolutional neural networks," Commun. ACM, vol. 60, no. 6,
    pp. 84–90, May 2017.
[3] B. Klaus and P. Horn, Robot Vision. Cambridge, MA, USA: MIT Press, 1986.` },
  { name: 'numbered with dots, a page number in the middle', want: ['Halpern', 'Rose', 'Murray'], text:
`References

1. Halpern SD, Ubel PA, Caplan AL. Solid-organ transplantation in HIV-infected patients. N Engl J Med.
2002 Jul 25;347(4):284-7.
2. Rose ME, Huerbin MB, Melick J, Marion DW, Palmer AM, Schiding JK, et al. Regulation of interstitial

14

excitatory amino acid concentrations after cortical contusion injury. Brain Res. 2002;935(1-2):40-6.
3. Murray PR, Rosenthal KS, Kobayashi GS, Pfaller MA. Medical microbiology. 4th ed. St. Louis: Mosby; 2002.` },
  { name: 'blank line between entries, hyphenated line ends', want: ['Gleick', 'Harris', 'Lorensen'], text:
`Works Cited

Gleick, James. Chaos: Making a New Science. Penguin, 1987.

Harris, Muriel. “Talk to Me: Engaging Reluctant Writers.” A Tutor’s Guide: Help-
ing Writers One to One, edited by Ben Rafoth, Heinemann, 2000, pp. 24–34.

Lorensen, Jutta. “Between Image and Word, Color, and Time: Jacob Lawrence’s The
Migration Series.” African American Review, vol. 40, no. 3, 2006, pp. 571–86.` },
  { name: 'one entry per line, no heading, same author twice with a dash', want: ['Born', 'Born', 'Walker'], text:
`Born, J. (2010a). Slow-wave sleep and the consolidation of long-term memory. World Journal of Biological Psychiatry, 11(sup1), 16–21.
———. (2010b). Sleep to remember. Neuroforum, 16(2), 54–61.
Walker, M. P. (2009). The role of sleep in cognition and emotion. Annals of the New York Academy of Sciences, 1156(1), 168–197.` },
];
