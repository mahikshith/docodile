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
];
