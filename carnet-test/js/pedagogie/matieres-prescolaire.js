    // Observables authentiques inspirés des composantes du Programme-cycle de l’éducation préscolaire (MEQ, 2021) — 4 constats MEQ (A=Très bien, C=Adéquatement, D=Certaines difficultés, E=Difficultés importantes ; B conservé en miroir de A pour rétrocompatibilité).
    const lvPresco = (tresBien, adequat, certainesDiff, diffImportantes) =>
      lv(tresBien, tresBien, adequat, certainesDiff, diffImportantes);

    const PRESCO_DOMAIN_SPECS = [
      ['presco_c1', 'Physique et moteur', 'Accroître son développement physique et moteur', [
        ['1. Motricité globale et coordination (courir, sauter, grimper, lancer)', lvPresco(
          'Coordonne ses mouvements avec aisance, équilibre et fluidité lors des jeux actifs et parcours moteurs variés.',
          'Coordonne adéquatement ses mouvements dans les activités motrices habituelles avec un bon équilibre.',
          'Hésite ou manque d’équilibre dans certains déplacements ; a besoin de modélisation ou d’encouragement.',
          'Éprouve des difficultés marquées de coordination ou d’équilibre malgré un accompagnement rapproché.'
        )],
        ['2. Motricité fine et manipulation (crayon, ciseaux, petits objets)', lvPresco(
          'Manipule les petits objets avec précision ; tient son crayon et découpe de façon assurée et fonctionnelle.',
          'Manipule les outils usuels (crayon, ciseaux, colle) avec une précision suffisante pour les tâches courantes.',
          'A besoin de rappels pour ajuster sa prise ou de soutien ponctuel pour découper et manipuler avec précision.',
          'Peine à tenir les outils ou à réaliser des gestes précis malgré un guidage individuel soutenu.'
        )],
        ['3. Conscience de son corps, sécurité et saines habitudes', lvPresco(
          'Reconnaît ses limites corporelles, respecte spontanément les règles de sécurité et adopte des gestes sains.',
          'Respecte généralement les règles de sécurité dans les jeux et les déplacements, avec quelques rappels usuels.',
          'A besoin de rappels fréquents pour ajuster sa force, respecter l’espace des autres ou agir de façon sécuritaire.',
          'Peine à reconnaître les dangers ou à réguler ses gestes physiques malgré une supervision constante.'
        )]
      ]],
      ['presco_c2', 'Affectif', 'Construire sa conscience de soi', [
        ['1. Expression de ses goûts, de ses émotions et de ses besoins', lvPresco(
          'Reconnaît et nomme clairement ses émotions, ses goûts et ses besoins dans des situations variées.',
          'Exprime ses besoins et ses émotions de base de façon compréhensible dans le quotidien de la classe.',
          'A besoin d’aide ou d’un support visuel pour identifier et exprimer ce qu’il ressent ou ce dont il a besoin.',
          'Exprime difficilement ses émotions ou ses besoins autrement que par des réactions intenses ou le retrait.'
        )],
        ['2. Prise d’initiatives, choix et autonomie dans les routines', lvPresco(
          'Fait des choix variés, amorce ses jeux avec assurance et accomplit les routines quotidiennes de façon autonome.',
          'Fait des choix dans les ateliers et suit les routines habituelles de la classe avec un rappel ponctuel.',
          'Hésite devant les choix ou a besoin d’étayage fréquent pour enchaîner les étapes des routines.',
          'Demeure très dépendant de l’adulte pour amorcer une activité ou vivre les routines quotidiennes.'
        )],
        ['3. Confiance en soi et régulation des émotions', lvPresco(
          'Accueille les petits défis avec confiance et utilise des moyens appropriés pour retrouver son calme.',
          'Persévère devant un obstacle simple et se calme adéquatement avec un bref accompagnement.',
          'Se décourage facilement ou a besoin d’un accompagnement rapproché pour accueillir une frustration.',
          'Éprouve de grandes difficultés à tolérer l’imprévu ou à se réguler malgré un soutien constant.'
        )]
      ]],
      ['presco_c3', 'Social', 'Vivre des relations harmonieuses avec les autres', [
        ['1. Jeu coopératif et entrée en relation avec les pairs', lvPresco(
          'Entre facilement en relation, partage ses idées et collabore harmonieusement dans les jeux avec les autres.',
          'Joue avec ses pairs, participe aux activités de groupe et accepte généralement les idées des autres.',
          'Joue surtout en parallèle ou a besoin d’aide pour s’intégrer, partager le matériel ou accueillir l’autre.',
          'Peine à entrer en relation de façon positive ou vit des échanges très tendus malgré le soutien de l’adulte.'
        )],
        ['2. Respect des règles de vie, du tour de parole et du matériel', lvPresco(
          'Respecte spontanément les règles de vie de la classe, attend son tour et prend soin du matériel commun.',
          'Respecte les règles de vie et les tours de parole dans la majorité des situations, avec un rappel occasionnel.',
          'A besoin de rappels fréquents pour attendre son tour, écouter le groupe ou ranger le matériel.',
          'Peine à respecter les règles de base du groupe malgré un encadrement constant et des repères visuels.'
        )],
        ['3. Trouve des solutions aux conflits', lvPresco(
          'Utilise ses mots pour exprimer son désaccord et propose des solutions équitables pour régler un conflit.',
          'Accepte de discuter d’un conflit et applique une solution proposée avec un léger guidage de l’adulte.',
          'A besoin de la médiation fréquente de l’adulte pour verbaliser le problème et accepter un compromis.',
          'Réagit de façon impulsive ou physique lors de désaccords malgré une médiation constante.'
        )]
      ]],
      ['presco_c4', 'Langagier', 'Communiquer à l’oral et à l’écrit', [
        ['1. Compréhension orale et écoute en contexte varié', lvPresco(
          'Comprend aisément les consignes en plusieurs étapes et les histoires lues ; fait des liens pertinents.',
          'Comprend les consignes simples et l’essentiel d’une histoire ou d’une causerie avec des repères usuels.',
          'A besoin de reformulations, de gestes ou d’appuis visuels pour comprendre les consignes ou le récit.',
          'Peine à comprendre les consignes courantes ou à suivre un échange oral malgré un soutien individuel.'
        )],
        ['2. Expression orale (vocabulaire, phrases, prise de parole)', lvPresco(
          'S’exprime avec un vocabulaire riche et des phrases claires pour raconter, expliquer et converser.',
          'Formule des phrases compréhensibles et utilise un vocabulaire adapté pour communiquer ses idées.',
          'Utilise des phrases courtes ou imprécises ; a besoin d’incitations pour se faire comprendre ou prendre la parole.',
          'Communique très peu à l’oral ou reste difficilement compréhensible malgré les encouragements répétés.'
        )],
        ['3. Éveil à la lecture, à l’écriture et conscience phonologique', lvPresco(
          'S’intéresse aux livres, joue avec les sons et les rimes, reconnaît plusieurs lettres et s’essaie à écrire.',
          'Explore les livres avec intérêt, repère son prénom et quelques lettres ou sons familiers en contexte.',
          'Manifeste un intérêt variable pour l’écrit ; a besoin d’accompagnement pour jouer avec les sons ou les lettres.',
          'Montre très peu d’éveil aux livres, aux sons ou aux traces écrites malgré des activités ludiques ciblées.'
        )]
      ]],
      ['presco_c5', 'Cognitif', 'Découvrir le monde qui l’entoure', [
        ['1. Curiosité, exploration et observation', lvPresco(
          'Explore son environnement avec curiosité, observe finement, pose des questions et partage ses découvertes.',
          'Participe aux explorations proposées, observe des détails évidents et s’intéresse aux nouveautés.',
          'A besoin d’être invité et guidé pour observer, manipuler ou s’engager dans une démarche de découverte.',
          'Demeure passif ou évite les situations d’exploration malgré un accompagnement soutenu.'
        )],
        ['2. Éveil aux mathématiques (dénombrement, formes, classement, suites)', lvPresco(
          'Dénombre avec justesse, classe, compare, reconnaît des formes et crée ou poursuit des suites logiques.',
          'Utilise adéquatement les notions de base (petits nombres, formes usuelles, tris simples) en manipulation.',
          'A besoin de matériel concret guidé pour dénombrer sans sauter d’objets, comparer ou classer.',
          'Peine à associer quantité et nombre ou à reconnaître des tris simples malgré un étayage individuel.'
        )],
        ['3. Raisonnement, mémoire et résolution de petits problèmes', lvPresco(
          'Établit des liens, anticipe, essaie différentes stratégies et persévère pour résoudre un petit problème.',
          'Trouve une solution simple à un problème courant et réinvestit des repères connus dans ses jeux.',
          'A besoin de pistes ou de questions guidées pour chercher une solution et mener son idée à terme.',
          'Abandonne rapidement ou agit par essais aléatoires sans repère malgré un accompagnement constant.'
        )]
      ]]
    ];

    PRESCO_DOMAIN_SPECS.forEach(([id, part, full, crits]) => {
      ALL_SUBJECTS_CONFIG.push({
        id,
        group: 'presco', groupLabel: 'Préscolaire', partLabel: part,
        shortName: `${part} — ${full}`,
        fullName: `Préscolaire — ${full}`,
        icon: 'P' + id.slice(-1), sharedCycles: true, prescoOnly: true,
        refUrl: 'https://www.quebec.ca/education/prescolaire-primaire-et-secondaire/programmes-formations-evaluation/programme-formation-ecole-quebecoise/education-prescolaire',
        criteria: crits.map(([title, cells], i) => observableCriterion(`${id}_${i + 1}`, title, cells))
      });
    });

    // Matières affichées = matières cochées pour le groupe actif (voir applyActiveSubjects)
    const SUBJECTS_CONFIG = ALL_SUBJECTS_CONFIG.slice();

    // 1er CYCLE (1re-2e année) & 2e CYCLE (3e-4e année) — 100 % HARMONISÉ AVEC LE 3e CYCLE
