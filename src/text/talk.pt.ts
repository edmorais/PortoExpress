import type { Talk } from './talk.en.ts';

export const pt: Talk = {
  boss: {
    name: 'Dona Odete',
    mornings: [
      'Bom dia! Sou a Dona Odete e mando nesta empresa. A empresa és tu, eu e o gato. Traz-me o carro inteiro.',
      'Voltaste! O gato perdeu a aposta. A partir de hoje levas duas encomendas de cada vez.',
      'A partir de hoje levas até três encomendas de cada vez. O carro aguenta. Quanto a ti, logo se vê.',
    ],
    requests: {
      onTime: [
        (many, bonus) => `Hoje quero ${many} encomendas a horas, e há mais ${bonus} para ti. Uma vez alguém nos chamou pontuais. Gostava de ouvir isso outra vez.`,
        (many, bonus) => `${many} encomendas a horas e levas mais ${bonus}. O relógio do escritório está adiantado, já agora. Fui eu, de propósito.`,
        (many, bonus) => `Prometi que ${many} encomendas chegavam a horas. Não me deixes ficar mal e tens mais ${bonus}.`,
      ],
      packages: [
        (many, bonus) => `Está aqui uma montanha de encomendas e o gato dorme lá no alto. Entrega ${many} e eu junto ${bonus}.`,
        (many, bonus) => `Hoje são ${many} encomendas, se faz favor, e mais ${bonus} se conseguires. Se não, a minha cunhada também tem carta.`,
        (many, bonus) => `Hoje quero ${many} encomendas fora da minha vista. Para mim, isso vale ${bonus}.`,
      ],
      perfect: [
        (many, bonus) => `Hoje quero ${many} encomendas sem um arranhão, por mais ${bonus}. Ontem alguém recebeu um puzzle. Tinha encomendado uma jarra.`,
        (many, bonus) => `«Frágil» não é um enfeite. ${many} encomendas sem um arranhão e dou-te mais ${bonus}.`,
        (many, bonus) => `Conduz como se eu fosse no banco de trás com a sopa ao colo. ${many} encomendas sem um arranhão: mais ${bonus}.`,
      ],
      money: [
        (many, bonus) => `Chegou a conta da luz. Ganha ${many} hoje e eu junto ${bonus}.`,
        (many, bonus) => `Se ganhares ${many} hoje, eu junto ${bonus}. O gato acha que tenho o coração mole.`,
        (many, bonus) => `Sonhei que ganhávamos ${many} num só dia. Faz-me a vontade e levas mais ${bonus}.`,
      ],
    },
    requestDone: [
      (bonus) => `Era mesmo isso que eu queria! ${bonus} para ti. Não digas ao gato.`,
      (bonus) => `Ora muito bem. ${bonus} para ti. Eu sabia. Quase que sabia.`,
      (bonus) => `Já está? ${bonus} para ti. Da próxima vez tenho de pedir mais.`,
    ],
    ruined: [
      'Que barulho foi esse? Não, não digas. No papel escrevo «perdida no nevoeiro».',
      'Essa encomenda já não se queixa. O cliente queixa-se, e tem o meu número.',
      'Disse que foram as gaivotas. Não acreditaram.',
    ],
    splash: ['Um carro não é um barco. Já confirmei nos documentos.', 'Se vires aí em baixo o meu guarda-chuva, traz.'],
    regulars: 'É cliente da casa. Trata bem quem é da casa: a gorjeta vai subindo, e contam-te coisas que a mim nunca contam.',
    everyone: 'Os seis clientes habituais já perguntam por ti. Eu e o gato estivemos a conversar. Podes ficar.',
    upgrades: {
      gps: 'Um GPS? No meu tempo abria-se a janela e perguntava-se a uma avó. A avó nunca se enganava.',
      boxes: 'Caixas almofadadas! Experimentei uma com um ovo, do segundo andar. Deu omelete na mesma, mas mais pequena.',
      tyres: 'Pneus novos, até que enfim. Os velhos estavam mais carecas do que o meu contabilista.',
      engine: 'Ouvi o motor novo aqui do escritório. O gato também. Ainda está debaixo do armário.',
      rack: 'Barras no tejadilho! É mais uma encomenda de cada vez. Cuidado com os ramos baixos e com as gaivotas ambiciosas.',
      van: 'Uma furgoneta só nossa! Já parecemos uma empresa a sério. Não deixes é ninguém ver o escritório.',
      bigVan: 'Isso não é um furgão, é um T1 com rodas. O gato já escolheu o quarto. Cuidado com as ruas estreitas!',
    },
    verdicts: [
      ['Toda a gente tem um dia mau. De preferência, não dois seguidos.', 'Também já tive dias melhores. Em 1987, por exemplo.', 'Digamos que foi o aquecimento.'],
      ['Um dia razoável. O carro só cheira um bocadinho a peixe.', 'Nada mau. O gato abriu um olho.', 'Dá para a gasolina e para um cimbalino. Curto.'],
      ['Bom trabalho. Já há quem reconheça o teu carro.', 'Que belo dia! Quase sorri. Pergunta ao gato.', 'Continua assim e ainda mando pintar a tabuleta.'],
      ['Excelente. A cidade inteira recebeu as encomendas.', 'Um dia destes merecia uma moldura. Primeiro tinha de comprar a moldura.', 'Magnífico! Amanhã compro as bolachas boas.'],
    ],
  },
  regulars: {
    graca: {
      name: 'Dona Graça', about: 'Costureira reformada. Nunca tem pressa.',
      story: [
        'Cara nova! O último nunca tocava à campainha. Só gritava. Já gosto de ti, meu anjo.',
        'As flores não são para mim. São para o senhor Adriano, do andar de cima. Não lhe digas quem as manda.',
        'Ele pensa que é a paróquia. A paróquia! Quarenta anos na mesma escada, e desconfia da paróquia.',
        'O bolo é para dois. Ontem bateu-me à porta com a cafeteira na mão. Conversámos até à meia-noite.',
        'Estas são para o casamento! Em junho, aos oitenta e quatro anos. Toma, meu anjo. Metade disto é obra tua.',
      ],
      later: ['O Adriano manda cumprimentos. Manda-os muito alto, é um bocadinho surdo.', 'Vens ao casamento, não vens? Traz o carro. Já cheira a flores.'],
      late: 'Vens tarde, meu anjo. Não faz mal, já aprendi a esperar. Mas o chá arrefeceu.',
      battered: 'Esta caixa já viu melhores dias. Eu também, mas a mim ninguém me deixou cair.',
    },
    baltasar: {
      name: 'Baltasar', about: 'Cozinheiro. Está sempre com pressa e paga bem a rapidez.',
      story: [
        'O peixe! Até que enfim. Abro daqui a quarenta minutos e tive uma ideia revolucionária. Não perguntes.',
        'Está bem, pergunta. Uma francesinha de peixe. Não faças essa cara. Os críticos fazem-na por ti.',
        'Já três pessoas provaram. Uma chorou. Decidi que foi de alegria.',
        'Precisava de pratos novos. Os antigos participaram numa conversa com um crítico.',
        'Está na ementa e fazem fila à chuva! Dei-lhe o nome do teu carro: a Expresso. Isto é a tua parte.',
      ],
      later: ['A Expresso esgotou outra vez! Passa cá depois das onze. Guardo sempre uma para ti.', 'Agora querem uma de carne. Carne, numa francesinha! Já não há respeito.'],
      late: 'Tarde! Os clientes esperam pelo prato, o prato espera por mim, e eu não espero por ninguém!',
      battered: 'O que fizeste a isto? Aqui quem pica sou eu!',
    },
    tome: {
      name: 'Tomé', about: 'Toca guitarra portuguesa, quase sempre à noite.',
      story: [
        'A minha guitarra! Quem a arranjou escreveu na caixa «tratar com amor». Trataste, não trataste?',
        'Uma carta dos vizinhos. Assinaram todos. Esta assinatura parece a do cão.',
        'Vou tocar no sábado! É o meu primeiro concerto fora de uma escada.',
        'Outra vez os vizinhos. Querem saber a que horas ensaio… para abrirem as janelas.',
        'Flores? Para mim? «Do prédio inteiro.» Fica com isto, a sério. É do primeiro concerto, e eu ia gastar tudo em cordas.',
      ],
      later: ['Ontem o primeiro andar queixou-se. Parei de tocar demasiado cedo.', 'Estou a escrever um fado sobre a tua buzina. Só tem uma nota, mas que nota.'],
      late: 'Vens tarde? Só me levantei agora.',
      battered: 'Só pelo som da caixa, já sei que alguma coisa desafinou.',
    },
    helena: {
      name: 'Professora Helena', about: 'Historiadora. Escreve sobre todas as ruas do Porto.',
      story: [
        'Cuidado com estes. São mais velhos do que o seu carro. Não muito, admito.',
        'Estou a escrever um livro sobre todas as ruas do Porto. Comecei em 1989. Já vou na letra B.',
        'Se a polícia implicar com o sentido proibido, diga que em 1887 era permitido. Tenho o documento.',
        'É o meu bisavô. Também entregava encomendas, com um boi. À hora de ponta era mais rápido.',
        'Os primeiros exemplares! Página 212: «um pequeno carro vermelho, sempre com pressa». Já faz parte da história. Esta nota também, aceite.',
      ],
      later: ['Comecei o segundo volume. É sobre as ruas que o seu carro sobe em contramão.', 'Os meus alunos perguntam se esse carro existe mesmo. Digo-lhes que olhem para os dois lados.'],
      late: 'Em 1755 o correio também se atrasou. Mas tinha havido um terramoto.',
      battered: 'Adoro coisas antigas que mostram a idade. Esta era nova.',
    },
    quintela: {
      name: 'Senhor Quintela', about: 'Engenheiro reformado. Repara em cada arranhão.',
      story: [
        'Chegou a horas. Vou tomar nota. Tomo nota de tudo.',
        'Não, não preciso de uma máquina de lavar. Preciso do motor. É para um projeto. Já falei demais.',
        'O protótipo funciona! Encontrou onze meias. Nenhuma é minha.',
        'Houve um incidente com o outro motor. A garagem ficou sem porta. Em compensação, tem muita luz.',
        'A patente! A primeira máquina do mundo que encontra a outra meia. Isto é seu: já calculei a sua parte.',
      ],
      later: ['Duzentas meias este mês. E a encomenda, outra vez a horas. Tomei nota das duas coisas.', 'Segue-se uma máquina que encontra tampas de caixas de plástico. Essa pode demorar dez anos.'],
      late: 'Atrasada. Tomei nota. A vermelho.',
      battered: 'Há aqui um arranhão. E aqui outro. Depois envio o desenho.',
    },
    bia: {
      name: 'Bia', about: 'Nove anos. Dirige o jornal da rua.',
      story: [
        'Sou a Bia, tenho nove anos e dirijo o jornal desta rua. A minha avó assina as encomendas. Eu assino os artigos.',
        'Uma pergunta para os nossos leitores: quantos espelhos já perdeste? As pessoas têm o direito de saber.',
        'Vendemos catorze exemplares! Treze à minha avó.',
        'O bolo é para a reunião da redação. Sou eu e o gato da avó. O gato vota sempre contra.',
        'Edição especial! Estás na primeira página! E a avó diz que isto é para ti, por serviços prestados à imprensa.',
      ],
      later: ['Já vamos em trinta exemplares! Contratei o meu irmão. Tem quatro anos. Faz o horóscopo.', 'É verdade que é um gato que manda na tua empresa? Tenho uma fonte.'],
      late: 'Título de amanhã: «Encomenda atrasada, rua em desespero». Já está na gráfica.',
      battered: 'Título de amanhã: «Carro ataca caixa». Queres comentar?',
    },
  },
};
