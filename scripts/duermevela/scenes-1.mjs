import { astronaut, at, birdFly, boat, c, cat, catAsleep, clip, cloud, crescent, e, fish, flower, glow, grass, hill, house, ladder, many, mist, moon, o, octopus, p, person, pine, r, rain, roundTree, s, sea, sky, stars, sun, turtle, umbrella, v, wave, whale } from './kit.mjs';

export const scenes = {
  // Una ballena cruza el cielo con un pueblo a cuestas
  ballena: () => sky('#2b2a66', '#7b4d91', '#f08a7c', '#ffd39a') + stars(60, 3, 300) + moon(478, 130, 44) + cloud(90, 250, .8, '#c98aa8', .7) + cloud(520, 330, .9, '#e79a9a', .8)
    + whale(290, 480, 1.18, '#35619c', '#d7e9ee')
    + at(245, 372, .62, house(-120, 6, 1, '#f3dcb8', '#c8553d') + house(-20, -4, 1.25, '#f7e8cc', '#3f7f7a') + house(84, 4, .95, '#e8c79a', '#8a4a7a')) + roundTree(120, 392, .34, '#f0a14a') + roundTree(362, 392, .4, '#6fae6a') + pine(395, 402, .4)
    + s('M176 300q-10-20 4-34t0-34', '#fff', 5, 'opacity=".5"') + cloud(60, 700, 1.7, '#ffe2c4') + cloud(470, 740, 2, '#ffd2b4') + cloud(260, 830, 2.4, '#fff0da'),

  // Fuera hace sol; solo llueve debajo del paraguas
  paraguas: () => sky('#58b7d8', '#a5dbe0', '#fdf0c8') + sun(490, 120, 48) + cloud(120, 130, .9) + cloud(400, 250, .6) + hill(700, '#8fcb7a', 4, 70) + hill(770, '#5fae6a', 8, 50)
    + clip(p('M150 380H590V800H150Z'), o(.55, p('M205 440H540L500 790H230Z', '#5a7bb0')) + rain(90, 5, '#e6f3ff', 225, 520, 480, 770)) + e(355, 788, 170, 22, '#6fa5cf') + s('M250 782q30-10 60 0t60 0', '#e6f3ff', 3)
    + umbrella(372, 520, 1.95, '#e0503f', '#f6c04c') + person(325, 786, 1.9, { coat: '#ffd34d', pose: 'hold', hair: '#6a3b2a', legs: '#3f5fa0' }) + flower(80, 830, 1, '#ff8fa8') + flower(520, 850, 1.1, '#fff', '#ffb545') + flower(135, 868, .8, '#c78bff') + grass(890, '#3f8a55', 3, 70, 46),

  // Alguien enrosca la luna como si fuera una bombilla
  bombilla: () => sky('#0f1238', '#27306d', '#5c4f94') + stars(110, 7, 700) + s('M330-10V120', '#c9c4e8', 5) + v(r(306, 104, 48, 44, '#8a86a8', 8), s('M306 118h48M306 132h48', '#5d597c', 4)) + moon(330, 236, 92, '#fff4cc', '#e6d193')
    + ladder(300, 800, 480, 1.15, '#b98552', -3) + person(262, 432, 1.35, { coat: '#e06a4a', pose: 'hold', hair: '#2f2a45', hat: 'sleep' }) + hill(850, '#2a2458', 5, 60) + house(90, 822, .8, '#6d5aa0', '#3a2f70') + house(500, 836, 1, '#7a61a8', '#40347a') + cat(430, 818, .55, '#17132e') + pine(560, 850, .8, '#1c1a46') + pine(30, 860, .9, '#1c1a46'),

  // Tormenta en una taza de té
  taza: () => sky('#f3c9a5', '#e79a86', '#a4506a') + v(p('M-20 720H620V920H-20Z', '#7a3b4f'), p('M-20 720H620V736H-20Z', '#a55a68')) + glow(300, 420, 330, '#fff0c8', .5)
    + v(e(300, 800, 230, 36, '#f6ead6'), e(300, 794, 170, 22, '#dcc7ac')) + v(p('M462 560C560 540 570 690 430 690L434 660C520 660 520 584 458 592Z', '#fdf6ea')) + v(p('M120 520H480C482 660 420 780 300 780S118 660 120 520Z', '#fdf6ea')) + s('M150 610q38 26 76 0t76 0 76 0 72 0', '#5a9bb5', 9)
    + clip(e(300, 520, 180, 46), r(110, 460, 380, 120, '#2f6f8c')) + clip(p('M100 200H500V530Q300 590 100 530Z'), v(p('M110 520Q150 470 200 505Q240 440 300 495Q350 430 400 500Q450 465 490 520L480 580H120Z', '#3f8aa5')), boat(300, 482, .95, '#a8432f', '#fff6e0', '#ffd35c', -12), v(p('M112 530Q170 500 220 535Q270 490 330 535Q390 500 488 528L470 590H130Z', '#5fb0c2'))) + s('M190 512q20-14 34 0M392 512q20-14 34 0', '#fff', 4)
    + cloud(200, 250, 1.2, '#5b5578') + cloud(400, 220, 1.35, '#4a456a') + cloud(300, 280, 1.2, '#6d668c') + v(p('M330 296L292 366H322L304 424L366 344H334L356 296Z', '#ffe06a')) + rain(26, 4, '#d6e8f5', 160, 440, 300, 450, 20),

  // Un gato enorme duerme sobre los tejados
  tejados: () => sky('#1c2350', '#4b4a86', '#c4708a', '#f6b48a') + stars(70, 9, 380) + crescent(120, 130, 44) + many(7, i => r(i * 92 - 10, 420 + (i * 53 % 90), 80, 200, '#3a3566')) + mist(430, '#f6b48a', .5, 200)
    + catAsleep(300, 640, 2.05, '#ee9a4d', '#cf7430') + many(6, i => at(-10 + i * 124, 800 + (i % 2) * 34, 1.5, house(0, 0, 1, ['#f3dcb8', '#e8b79a', '#cfe0d8', '#f0cfa0', '#e3c1c9', '#d9d3ee'][i], ['#a8433a', '#3f6f7a', '#8a4a7a', '#4f7a55', '#b8643a', '#5a4f8f'][i]))) + many(5, i => at(50 + i * 128, 900 + (i % 2) * 20, 1.4, house(0, 0, 1, ['#e8c79a', '#f7e8cc', '#e0b5a0', '#d8e4c8', '#f3dcb8'][i], ['#5a4f8f', '#b8643a', '#3f7f7a', '#a8433a', '#7a4a6a'][i])))
    + many(3, i => o(.8 - i * .2, `<text x="${70 + i * 34}" y="${470 - i * 44}" font-family="Georgia" font-size="${34 + i * 12}" font-weight="700" fill="#fff" transform="rotate(${-12 + i * 8} ${70 + i * 34} ${470 - i * 44})">z</text>`)),

  // Un pulpo camarero sirve ocho mesas a la vez
  pulpo: () => sky('#0d3d54', '#14647a', '#2f93a0') + many(5, i => o(.13, p(`M${60 + i * 120}-20L${-60 + i * 130} 920H${60 + i * 150}L${100 + i * 120}-20Z`, '#e8fff6'))) + octopus(300, 560, 1.75, '#e0607f', '#f59ab0')
    + v(p('M250 505L300 520L350 505V545L300 530L250 545Z', '#2b2230')) + v(...[[210, 500, 60, 470, 70, 380], [230, 530, 40, 640, 90, 690], [262, 540, 190, 700, 210, 790], [390, 500, 540, 470, 530, 380], [370, 530, 560, 640, 510, 690], [338, 540, 410, 700, 390, 790]].map(([a, b, x1, y1, x, y]) => s(`M${a} ${b}C${x1} ${b + 20} ${x1} ${y1} ${x} ${y}`, '#e0607f', 27)))
    + [[70, 372], [90, 682], [210, 784], [530, 372], [510, 682], [390, 784]].map(([x, y], i) => v(e(x, y, 58, 10, '#e9edf5')) + [v(p(`M${x - 34} ${y - 6}C${x - 34} ${y - 62} ${x + 34} ${y - 62} ${x + 34} ${y - 6}Z`, '#c9d2e6'), c(x, y - 52, 6, '#c9d2e6')), v(p(`M${x - 26} ${y - 8}L${x} ${y - 66}L${x + 28} ${y - 8}Z`, '#ffd27a'), c(x - 4, y - 24, 5, '#e0503f'), c(x + 8, y - 16, 4, '#e0503f')), v(p(`M${x - 24} ${y - 34}H${x + 24}L${x + 17} ${y - 6}H${x - 17}Z`, '#f7e8cc'), c(x - 9, y - 40, 14, '#ff9fc0'), c(x + 10, y - 42, 14, '#a5e0c8')), v(p(`M${x - 14} ${y - 60}H${x + 14}L${x + 4} ${y - 34}V${y - 10}H${x - 4}V${y - 34}Z`, '#bdf0ff')), v(r(x - 30, y - 38, 60, 32, '#ffb7c8', 6), r(x - 30, y - 24, 60, 7, '#fff6e0'), c(x, y - 44, 7, '#e0503f')), fish(x - 6, y - 20, .52, '#ff9147')][i]).join('')
    + many(16, i => c((i * 83) % 600, (i * 137) % 860, 3 + i % 5, '#fff', 'opacity=".28"')),

  // Un astronauta riega la única flor de la luna
  jardinero: () => sky('#0a0b24', '#1c1c4a', '#3b2f6b') + stars(130, 12, 640) + v(c(450, 190, 74, '#3f8fc4'), p('M392 170Q420 130 452 150Q470 176 440 190Q410 214 392 170M470 210Q500 186 514 214Q500 246 474 238Z', '#6fc08a')) + glow(450, 190, 170, '#8fd0ff', .35) + hill(700, '#8f8ca8', 6, 50) + hill(770, '#c3bfd6', 2, 40) + many(6, i => o(.5, e(60 + i * 104, 810 + (i % 3) * 28, 34 - i % 3 * 7, 10, '#8d88a8')))
    + astronaut(210, 770, 1.7) + v(at(310, 660, 1, p('M-34-20H26V30H-34Z', '#4fb0a0') + p('M26-6L70-32L76-24L26 18Z', '#4fb0a0') + p('M66-40L90-26L80-12L62-26Z', '#4fb0a0') + s('M-34-10Q-66 6-34 24', '#4fb0a0', 8))) + rain(16, 3, '#9fdcff', 380, 440, 640, 740, 14) + flower(420, 790, 1.9, '#ff6f8f', '#ffd35c', '#5fae6a', 74),

  // Una tortuga lleva una isla entera en el caparazón
  tortuga: () => sky('#ffd9a0', '#f9a98a', '#7fb8c0') + sun(300, 230, 62, '#fff0b8') + cloud(90, 170, .7, '#fff', .8) + cloud(520, 220, .8, '#fff', .8) + sea(520, '#4fa5b5', '#13506e') + turtle(300, 700, 2.1, '#5a9a63', '#b8d488') + v(p('M160 470Q230 420 300 440Q390 410 450 480Q380 500 300 498Q210 500 160 470', '#e9cf8f'))
    + v(s('M250 450Q240 380 276 310', '#8a5a3c', 13), ...[-150, -100, -40, 10, 50].map(a => at(276, 308, 1, p('M0 0Q36-34 84-14Q42-10 0 0', '#3f9a5a'), a))) + house(370, 458, .95, '#fff0d8', '#d9634a') + person(196, 462, .55, { coat: '#ff8a4d', pose: 'up' }) + wave(780, '#1f6a86', 14, 10) + wave(830, '#134d6b', 16, -30) + birdFly(120, 340, .5) + birdFly(480, 370, .4, '#fff', true)
};
