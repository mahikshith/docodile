// Papers with planted citation mistakes, for the citation checker (dist/cite-check.js).
// `want`: findings that must be reported, each as [code, a piece of the paper the finding must sit on].
// `clean`: pieces of the paper that must carry no finding at all (things that look like citations and are not,
// and correct citations in awkward forms). The works are real; the mistakes are planted.
export const PAPERS = [
  { name: 'APA 7 essay', style: 'apa7',
    want: [
      ['name-differs', 'Dieklemann & Born, 2010'],
      ['and-amp', 'Walker and Stickgold, 2006'],
      ['and-amp', 'Tononi & Cirelli (2014)'],
      ['etal-needed', 'Gais, Lucas, & Born, 2006'],
      ['etal-wrong', 'Rasch et al., 2013'],
      ['year-differs', 'Stickgold, 2015'],
      ['not-listed', 'Carskadon, 2011'],
      ['etal-form', 'Mednick et al, 2003'],
      ['letter-missing', 'Walker, M. P. (2009). The role of sleep in cognition'],
      ['not-cited', 'Hobson, J. A., & Pace-Schott'],
      ['order', 'Tononi, G., & Cirelli, C. (2014)'],
      ['doi-form', 'doi:10.1038/nrn2762'],
      ['retrieved-from', 'Retrieved from https://www.who.int'],
      ['no-year', 'Yoo, S. S., Hu, P. T.'],
      ['duplicate', 'Rasch, B., & Born, J. (2013). About sleep’s role'],
    ],
    clean: [
      '(Walker & Stickgold, 2006)', 'Jenkins and Dallenbach (1924)', '(Born et al., 2006; Rasch & Born, 2013)', '(Mednick et al., 2003)',
      'Diekelmann and Born (2010)', '(n = 42)', '(M = 3.4, SD = 1.2)', '(see Table 2)', 'in 2019',
      '(e.g., Stickgold, 2005; see also Walker & Stickgold, 2006)', 'Stickgold’s (2005)', '(Jenkins & Dallenbach, 1924, pp. 605–607)',
      '(World Health Organization [WHO], 2020)', '(WHO, 2020)', 'Yoo et al. (2007)', '(Tononi & Cirelli, 2014, p. 14)',
    ],
    text:
`Sleep and memory in undergraduate students

Introduction

Sleep supports the consolidation of newly learned material (Walker & Stickgold, 2006). The first experimental evidence came from Jenkins and Dallenbach (1924), who found that recall was better after sleep than after an equal period of waking. Later work confirmed the effect for declarative tasks (Born et al., 2006; Rasch & Born, 2013) and for perceptual skills (Mednick et al., 2003).

Diekelmann and Born (2010) proposed that slow-wave sleep and rapid eye movement sleep play complementary roles. This view of active consolidation (Dieklemann & Born, 2010) has shaped most of the work since. Tononi & Cirelli (2014) argued instead that sleep renormalises synaptic strength, a claim they tie to the cost of learning (Tononi & Cirelli, 2014, p. 14).

Declarative memory benefits most from early sleep (Gais, Lucas, & Born, 2006), although the size of the benefit is disputed (Rasch et al., 2013). Reviews of the field (e.g., Stickgold, 2005; see also Walker & Stickgold, 2006) agree on the main finding, and Stickgold’s (2005) account remains the one most often taught. A later summary (Stickgold, 2015) repeats it. The link with emotion is covered by Walker (2009), and with plasticity in general (Walker and Stickgold, 2006).

Method

Students were recruited in 2019 from two courses (n = 42). Sleep need in this age group is high (Carskadon, 2011), and activity guidelines were taken from the World Health Organization (World Health Organization [WHO], 2020). Naps were allowed, since a nap can be as useful as a night (Mednick et al, 2003). Participants who slept less than six hours were analysed separately, following Yoo et al. (2007).

Results

Recall after sleep was higher than after waking (M = 3.4, SD = 1.2), as in the original study (Jenkins & Dallenbach, 1924, pp. 605–607). Group means are given below (see Table 2). The guideline for activity was met by most students (WHO, 2020).

References

Born, J., Rasch, B., & Gais, S. (2006). Sleep to remember. The Neuroscientist, 12(5), 410–424. https://doi.org/10.1177/1073858406292647
Diekelmann, S., & Born, J. (2010). The memory function of sleep. Nature Reviews Neuroscience, 11(2), 114–126. doi:10.1038/nrn2762
Gais, S., Lucas, B., & Born, J. (2006). Sleep after learning aids memory recall. Learning & Memory, 13(3), 259–262. https://doi.org/10.1101/lm.132106
Hobson, J. A., & Pace-Schott, E. F. (2002). The cognitive neuroscience of sleep: Neuronal systems, consciousness and learning. Nature Reviews Neuroscience, 3(9), 679–693.
Jenkins, J. G., & Dallenbach, K. M. (1924). Obliviscence during sleep and waking. The American Journal of Psychology, 35(4), 605–612.
Mednick, S., Nakayama, K., & Stickgold, R. (2003). Sleep-dependent learning: A nap is as good as a night. Nature Neuroscience, 6(7), 697–698.
Rasch, B., & Born, J. (2013). About sleep's role in memory. Physiological Reviews, 93(2), 681–766.
Rasch, B., & Born, J. (2013). About sleep’s role in memory. Physiological Reviews, 93(2), 681–766.
Stickgold, R. (2005). Sleep-dependent memory consolidation. Nature, 437(7063), 1272–1278.
Walker, M. P. (2009). The role of sleep in cognition and emotion. Annals of the New York Academy of Sciences, 1156(1), 168–197.
Walker, M. P. (2009). The role of slow wave sleep in memory processing. Journal of Clinical Sleep Medicine, 5(2 Suppl), S20–S26.
Walker, M. P., & Stickgold, R. (2006). Sleep, memory, and plasticity. Annual Review of Psychology, 57, 139–166.
Tononi, G., & Cirelli, C. (2014). Sleep and the price of plasticity: From synaptic and cellular homeostasis to memory consolidation and integration. Neuron, 81(1), 12–34.
World Health Organization. (2020). WHO guidelines on physical activity and sedentary behaviour. Retrieved from https://www.who.int/publications/i/item/9789240015128
Yoo, S. S., Hu, P. T., Gujar, N., Jolesz, F. A., & Walker, M. P. A deficit in the ability to form new human memories without sleep. Nature Neuroscience, 10(3), 385–392.
` },

  { name: 'Harvard report', style: 'harvard',
    want: [
      ['and-amp', 'Kahneman & Tversky, 1979'],
      ['year-differs', 'Putnam, 2001'],
      ['not-listed', 'Thaler and Sunstein, 2008'],
      ['not-cited', 'Bell, J. (2014)'],
      ['etal-wrong', 'Braun et al., 2006'],
    ],
    clean: ['(Kahneman and Tversky, 1979)', 'Putnam (2000)', '(Braun and Clarke, 2006, p. 79)', '(Kuhn 1962)', '(Figure 3)', '(2019/20)', 'Braun and Clarke (2006)'],
    text:
`Choice, habit and community

People weigh losses more heavily than gains (Kahneman and Tversky, 1979). The finding has been repeated many times (Kahneman & Tversky, 1979) and underlies the idea of the nudge (Thaler and Sunstein, 2008). Putnam (2000) describes the decline of shared activity, and the later edition says the same (Putnam, 2001). Shifts of this kind have been compared with changes of paradigm (Kuhn 1962).

Interviews were coded by theme (Braun and Clarke, 2006, p. 79). Braun and Clarke (2006) describe six steps, although the steps are often merged in practice (Braun et al., 2006). Results for the latest cohort (2019/20) are shown below (Figure 3).

Reference list

Bell, J. (2014) Doing your research project. 6th edn. Maidenhead: Open University Press.
Braun, V. and Clarke, V. (2006) ‘Using thematic analysis in psychology’, Qualitative Research in Psychology, 3(2), pp. 77–101.
Kahneman, D. and Tversky, A. (1979) ‘Prospect theory: an analysis of decision under risk’, Econometrica, 47(2), pp. 263–291.
Kuhn, T.S. (1962) The structure of scientific revolutions. Chicago: University of Chicago Press.
Putnam, R.D. (2000) Bowling alone: the collapse and revival of American community. New York: Simon & Schuster.
` },

  { name: 'IEEE paper with numbers', style: 'ieee',
    want: [
      ['number-missing', '[9]'],
      ['not-cited', '[6] B. Klaus'],
      ['number-order', '[2]'],
    ],
    clean: ['[1]', '[3]–[5]', '[1], [7]', '[4, 8]', 'x[i]', '[Online]'],
    text:
`Residual networks for small images

I. INTRODUCTION

Deep networks are hard to train [2]. Residual connections ease the problem [1], and several variants followed [3]–[5]. Attention has since replaced convolution in many tasks [1], [7]. We write x[i] for the i-th input. Optimisers matter as much as the architecture [4, 8], and one recent claim [9] goes further.

REFERENCES

[1] K. He, X. Zhang, S. Ren, and J. Sun, "Deep residual learning for image recognition," in Proc. IEEE Conf. Comput. Vis. Pattern Recognit., 2016, pp. 770–778.
[2] Y. Bengio, P. Simard, and P. Frasconi, "Learning long-term dependencies with gradient descent is difficult," IEEE Trans. Neural Netw., vol. 5, no. 2, pp. 157–166, Mar. 1994.
[3] G. Huang, Z. Liu, L. van der Maaten, and K. Q. Weinberger, "Densely connected convolutional networks," in Proc. IEEE Conf. Comput. Vis. Pattern Recognit., 2017, pp. 4700–4708.
[4] D. P. Kingma and J. Ba, "Adam: A method for stochastic optimization," 2014, arXiv:1412.6980. [Online]. Available: https://arxiv.org/abs/1412.6980
[5] S. Zagoruyko and N. Komodakis, "Wide residual networks," in Proc. Brit. Mach. Vis. Conf., 2016, pp. 87.1–87.12.
[6] B. Klaus and P. Horn, Robot Vision. Cambridge, MA, USA: MIT Press, 1986.
[7] A. Vaswani et al., "Attention is all you need," in Adv. Neural Inf. Process. Syst., vol. 30, 2017, pp. 5998–6008.
[8] I. Loshchilov and F. Hutter, "Decoupled weight decay regularization," in Proc. Int. Conf. Learn. Represent., 2019.
` },

  { name: 'a paper with nothing wrong', style: 'apa7', want: [],
    clean: ['(Kahneman & Tversky, 1979)', 'Braun and Clarke (2006)', '(Kuhn, 1962, p. 10)', '(American Psychological Association [APA], 2020)', '(APA, 2020)', '(Born, 2010a, 2010b)', '(Zhang & Li, in press)', '(de la Fuente et al., 2020)', 'O’Connor (2018)'],
    text:
`A short note

Losses loom larger than gains (Kahneman & Tversky, 1979). Braun and Clarke (2006) set out a method, and Kuhn's account of change is still read (Kuhn, 1962, p. 10). Style follows the manual (American Psychological Association [APA], 2020), which is strict about capitals (APA, 2020). Sleep matters too (Born, 2010a, 2010b). Reading without spaces has been studied (Zhang & Li, in press), as have names (de la Fuente et al., 2020), and O’Connor (2018) agrees.

References

American Psychological Association. (2020). Publication manual of the American Psychological Association (7th ed.). https://doi.org/10.1037/0000165-000
Born, J. (2010a). Slow-wave sleep and the consolidation of long-term memory. World Journal of Biological Psychiatry, 11(sup1), 16–21.
Born, J. (2010b). Sleep to remember. Neuroforum, 16(2), 54–61.
Braun, V., & Clarke, V. (2006). Using thematic analysis in psychology. Qualitative Research in Psychology, 3(2), 77–101. https://doi.org/10.1191/1478088706qp063oa
de la Fuente, R., van der Berg, A. B., & O’Connor-Smith, J. (2020). Naming conventions across cultures. Journal of Onomastics, 12(4), 1–19.
Kahneman, D., & Tversky, A. (1979). Prospect theory: An analysis of decision under risk. Econometrica, 47(2), 263–291.
Kuhn, T. S. (1962). The structure of scientific revolutions. University of Chicago Press.
O’Connor, P. (2018). Small samples. Tiny Press.
Zhang, Y., & Li, W. (in press). Reading without spaces: Eye movements in Chinese. Cognition.
` },
  // Three papers the checker had not seen when it was built (a line break inside a citation, a group named in full,
  // "& the ABC Research Group", a figure after the year, an enumeration in round brackets).
  { name: 'APA 7, wrapped like PDF text', style: 'apa7',
    want: [['and-amp', 'Todd & Gigerenzer (2000)'], ['not-listed', 'Smith (2020)']],
    clean: [`(Tversky &
Kahneman, 1974; Kahneman & Tversky, 1979)`, `Organisation for Economic Co-operation and Development (2017)`, `OECD (2019)`, `Gigerenzer et al. (1999)`, `(Johnson & Goldstein, 2003, Figure 1)`, `(N = 1,204; 52% female)`, `(see Appendix A)`, `(95% CI [8, 16])`, `(and again in 2008)`, `(J. Doe, personal communication, May 3, 2020)`, `Madrian and Shea's (2001)`, `Kahneman, D., & Tversky, A. (1979). Prospect theory: An analysis of decision under risk. Econometrica, 47(2), 263–291.`, `Tversky, A., & Kahneman, D. (1974). Judgment under uncertainty: Heuristics and biases. Science, 185(4157), 1124–1131.`, `Organisation for Economic Co-operation and Development. (2017). Behavioural insights and public policy: Lessons from around
    the world. OECD Publishing. https://doi.org/10.1787/9789264270480-en`, `Gigerenzer, G., Todd, P. M., & the ABC Research Group. (1999). Simple heuristics that make us smart. Oxford University Press.`],
    text:
`The economics of attention

Attention is scarce (Simon, 1971). Kahneman (2011) popularised the two-system view, building on earlier work (Tversky &
Kahneman, 1974; Kahneman & Tversky, 1979). As Thaler and Sunstein (2008, p. 6) put it, "a nudge is any aspect of the choice
architecture". Others disagree (Gigerenzer, 2015; cf. Sunstein, 2014). In the 1970s (and again in 2008) the debate shifted.
According to the OECD (2019), policy use is growing; see also Organisation for Economic Co-operation and Development (2017).
Gigerenzer et al. (1999) argued for simple heuristics, and so did Todd & Gigerenzer (2000). Smith (2020) is not here.
The sample (N = 1,204; 52% female) was drawn in May 2021 (see Appendix A). Costs fell by 12% (95% CI [8, 16]).
Madrian and Shea's (2001) classic study showed default effects; Johnson and Goldstein (2003) extended it to organ donation
(Johnson & Goldstein, 2003, Figure 1). Personal communication is not listed (J. Doe, personal communication, May 3, 2020).

References
Gigerenzer, G. (2015). On the supposed evidence for libertarian paternalism. Review of Philosophy and Psychology, 6(3),
    361–383. https://doi.org/10.1007/s13164-015-0248-1
Gigerenzer, G., Todd, P. M., & the ABC Research Group. (1999). Simple heuristics that make us smart. Oxford University Press.
Johnson, E. J., & Goldstein, D. (2003). Do defaults save lives? Science, 302(5649), 1338–1339.
Kahneman, D. (2011). Thinking, fast and slow. Farrar, Straus and Giroux.
Kahneman, D., & Tversky, A. (1979). Prospect theory: An analysis of decision under risk. Econometrica, 47(2), 263–291.
Madrian, B. C., & Shea, D. F. (2001). The power of suggestion: Inertia in 401(k) participation and savings behavior. The
    Quarterly Journal of Economics, 116(4), 1149–1187.
Organisation for Economic Co-operation and Development. (2017). Behavioural insights and public policy: Lessons from around
    the world. OECD Publishing. https://doi.org/10.1787/9789264270480-en
Organisation for Economic Co-operation and Development. (2019). Tools and ethics for applied behavioural insights: The BASIC
    toolkit. OECD Publishing.
Simon, H. A. (1971). Designing organizations for an information-rich world. In M. Greenberger (Ed.), Computers,
    communications, and the public interest (pp. 37–72). Johns Hopkins Press.
Sunstein, C. R. (2014). Why nudge? The politics of libertarian paternalism. Yale University Press.
Thaler, R. H., & Sunstein, C. R. (2008). Nudge: Improving decisions about health, wealth, and happiness. Yale University Press.
Todd, P. M., & Gigerenzer, G. (2000). Précis of Simple heuristics that make us smart. Behavioral and Brain Sciences, 23(5),
    727–741.
Tversky, A., & Kahneman, D. (1974). Judgment under uncertainty: Heuristics and biases. Science, 185(4157), 1124–1131.
` },
  { name: 'Chicago author-date, no brackets', style: 'chicago17-author-date',
    want: [['name-differs', 'Fourcade and Healey (2007)'], ['not-listed', 'Hirschman (1977)']],
    clean: [`(Granovetter 1985; Zelizer 1994, 12–15)`, `Granovetter (1985, 487)`, `(Callon, Millo, and Muniesa 2007)`, `(MacKenzie et al. 2012)`, `(Satz 2010)`, `Sandel (2012)`, `Polanyi (1944)`, `(Becker 1976)`, `Fourcade and Healy (2007)`],
    text:
`Markets and morals

Polanyi (1944) saw markets as embedded. Later writers agree (Granovetter 1985; Zelizer 1994, 12–15), though some do not (Becker 1976). Granovetter (1985, 487) is explicit. Fourcade and Healy (2007) review the field; see also Fourcade and Healey (2007). Sandel (2012) is listed, Satz 2010 is too (Satz 2010). Three authors appear in full (Callon, Millo, and Muniesa 2007) while four or more are shortened (MacKenzie et al. 2012). Hirschman (1977) is missing.

References

Becker, Gary S. 1976. The Economic Approach to Human Behavior. Chicago: University of Chicago Press.
Callon, Michel, Yuval Millo, and Fabian Muniesa, eds. 2007. Market Devices. Oxford: Blackwell.
Fourcade, Marion, and Kieran Healy. 2007. “Moral Views of Market Society.” Annual Review of Sociology 33:285–311.
Granovetter, Mark. 1985. “Economic Action and Social Structure: The Problem of Embeddedness.” American Journal of Sociology 91 (3): 481–510.
MacKenzie, Donald, Daniel Beunza, Yuval Millo, and Juan Pablo Pardo-Guerra. 2012. “Drilling Through the Allegheny Mountains: Liquidity, Materiality and High-Frequency Trading.” Journal of Cultural Economy 5 (3): 279–96.
Polanyi, Karl. 1944. The Great Transformation. New York: Farrar & Rinehart.
Sandel, Michael J. 2012. What Money Can’t Buy: The Moral Limits of Markets. New York: Farrar, Straus and Giroux.
Satz, Debra. 2010. Why Some Things Should Not Be for Sale: The Moral Limits of Markets. Oxford: Oxford University Press.
Zelizer, Viviana A. 1994. The Social Meaning of Money. New York: Basic Books.
` },
  { name: 'Vancouver with round brackets and an enumeration', style: 'ieee',
    want: [['number-missing', '(9)'], ['not-cited', '7. Riffenburgh RH. Statistics in medicine. 2nd ed. Amsterdam: Elsevier Academic Press; 2006.']],
    clean: [`(1) age over 40 and (2) no prior stroke`, `Hypertension is common (1)`, `(2,3)`, `(4-6)`, `1. Petitti DB`, `2. Fauci AS`],
    text:
`Background
Hypertension is common (1). Treatment lowers risk (2,3) and several trials agree (4-6). We used two criteria: (1) age over 40 and (2) no prior stroke. One estimate (9) is not in the list.

References
1. Petitti DB, Crooks VC, Buckwalter JG, Chiu V. Blood pressure levels before dementia. Arch Neurol. 2005 Jan;62(1):112-6.
2. Fauci AS, Lane HC, Redfield RR. Covid-19 - navigating the uncharted. N Engl J Med. 2020;382(13):1268-9.
3. Halpern SD, Ubel PA, Caplan AL. Solid-organ transplantation in HIV-infected patients. N Engl J Med. 2002 Jul 25;347(4):284-7.
4. Rose ME, Huerbin MB, Melick J, et al. Regulation of interstitial excitatory amino acid concentrations after cortical contusion injury. Brain Res. 2002;935(1-2):40-6.
5. Murray PR, Rosenthal KS, Kobayashi GS, Pfaller MA. Medical microbiology. 4th ed. St. Louis: Mosby; 2002.
6. Jenkins PF. Making sense of the chest x-ray: a hands-on guide. New York: Oxford University Press; 2005.
7. Riffenburgh RH. Statistics in medicine. 2nd ed. Amsterdam: Elsevier Academic Press; 2006.
` },
  // Awkward forms that are all correct: quotations, block quotes, secondary sources, years written oddly, names in other scripts.
  { name: 'awkward but correct citations', style: 'apa7',
    want: [['retrieved-from', 'Retrieved from']],
    clean: [`"memory is reconstructive (Bartlett, 1932)"`, `(Walker, 2009, p. 12)`, `(Ebbinghaus, 1885, as cited in Baddeley, 1997)`, `(Wundt 1874, cited in Boring 1950)`, `(Smith, 2010; 2012)`, `Smith (2010; see also Jones 2011)`, `(Boring 1950: 45)`, `(A. Lee, 2015; B. Lee, 2016)`, `Marx (1867/1990)`, `(Marx, [1867] 1990)`, `(Brown, forthcoming)`, `(Green, n.d.-a; Green, n.d.-b)`, `King Jr. (1963)`, `O’Brien-Smith (2019)`, `van der Berg (2018)`, `Иванов (2015)`, `王晓明 (2016)`, `effect2`, `Smith, J. (2012). Second paper. Journal A, 3, 1–10.`, `Green, P. (n.d.-b). Second page. https://example.org/b`],
    text:
`Quoting and secondary sources

As one author put it, "memory is reconstructive (Bartlett, 1932)" and others agreed. A block quote follows:

    Sleep consolidates memory in ways that are still debated (Walker, 2009, p. 12).

Ibid. Older work is often read second-hand (Ebbinghaus, 1885, as cited in Baddeley, 1997). Harvard writers put it as (Wundt 1874, cited in Boring 1950). Smith has two papers (Smith, 2010; 2012) and Smith (2010; see also Jones 2011) says so. Harvard pages come after a colon (Boring 1950: 45). Two Lees are cited (A. Lee, 2015; B. Lee, 2016). Marx (1867/1990) and (Marx, [1867] 1990) are the same. An old manuscript (Anon., ca. 1500) and work to come (Brown, forthcoming) and two undated pages (Green, n.d.-a; Green, n.d.-b). King Jr. (1963) wrote a letter, O’Brien-Smith (2019) replied, van der Berg (2018) and Иванов (2015) and 王晓明 (2016) too. Footnotes in plain digits like effect2 are left alone.

References
Baddeley, A. (1997). Human memory: Theory and practice. Psychology Press.
Bartlett, F. C. (1932). Remembering. Cambridge University Press.
Boring, E. G. (1950). A history of experimental psychology. Appleton-Century-Crofts.
Brown, T. (forthcoming). The next book. Penguin.
Green, P. (n.d.-a). First page. Retrieved from https://example.org/a
Green, P. (n.d.-b). Second page. https://example.org/b
Jones, K. (2011). Another view. Journal of Views, 2(1), 1–9.
King, M. L., Jr. (1963). Letter from Birmingham jail. American Friends Service Committee.
Lee, A. (2015). First Lee. Journal of Lees, 1, 1–2.
Lee, B. (2016). Second Lee. Journal of Lees, 2, 3–4.
Marx, K. (1990). Capital (Vol. 1). Penguin. (Original work published 1867)
O’Brien-Smith, R. (2019). A reply. Irish Journal, 3, 1–9.
Smith, J. (2010). First paper. Journal A, 1, 1–10.
Smith, J. (2012). Second paper. Journal A, 3, 1–10.
van der Berg, H. (2018). Dutch names. Journal B, 4, 5–6.
Walker, M. P. (2009). The role of sleep in cognition and emotion. Annals of the New York Academy of Sciences, 1156, 168–197.
Иванов, И. И. (2015). Теория вероятностей. Наука.
王晓明. (2016). 数据挖掘导论. 清华大学出版社.
` },
  // A law paper that cites in footnotes: no author-date citations, so only the list is checked.
  { name: 'footnotes (OSCOLA)', style: 'harvard',
    want: [['duplicate', 'Endicott T, Administrative Law (4th edn, OUP 2018)\nEndicott T, Administrative Law (4th edn, OUP 2018)']],
    clean: [`legality.1`, `OUP 2018) 12.`, `[2005] PL 440.`, `[2017] UKSC 5.`, `Craig P, ‘Theory, “Pure Theory” and Values in Public Law’ [2005] PL 440`],
    text:
`Judicial review and the rule of law

The courts have long insisted on legality.1 Craig argues that theory matters,2 and Endicott agrees.3 The point was made again in the Supreme Court.4

1 Paul Craig, ‘Theory, “Pure Theory” and Values in Public Law’ [2005] PL 440.
2 ibid 445.
3 Timothy Endicott, Administrative Law (4th edn, OUP 2018) 12.
4 R (Miller) v Secretary of State for Exiting the European Union [2017] UKSC 5.

Bibliography
Craig P, ‘Theory, “Pure Theory” and Values in Public Law’ [2005] PL 440
Endicott T, Administrative Law (4th edn, OUP 2018)
Endicott T, Administrative Law (4th edn, OUP 2018)
` },
];
