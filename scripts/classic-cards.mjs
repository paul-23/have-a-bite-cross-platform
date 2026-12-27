// Ilustraciones y textos de los cinco juegos clásicos en el lobby. Los demás salen de su catálogo.
import { classicTitles } from '../src/game-titles.js';

export const classicCards = {
  frases: {
    title: classicTitles.frases, genre: 'Humor', description: 'Completa las frases con las respuestas más absurdas. Que gane quien tenga menos vergüenza.',
    art: `<div class="mini-card white back">Toma 2 tazas.<small>LS.</small></div><div class="mini-card black front">Piedra, papel o ________.<small>LS.</small></div><span class="decor d1">*</span><span class="decor d2">✦</span>`
  },
  organos: {
    title: classicTitles.organos, genre: 'Estrategia', description: 'Protege tus órganos, infecta a tus rivales y sobrevive a los tratamientos más inesperados.',
    art: `<div class="organ-card organ-a"><svg class="lobby-organ" viewBox="0 0 64 64"><use href="organos/organs.svg#red"></use></svg><small>ÓRGANO</small></div><div class="organ-card organ-b"><svg class="lobby-organ" viewBox="0 0 64 64"><use href="organos/organs.svg#virus"></use></svg><small>VIRUS</small></div><div class="organ-card organ-c"><svg class="lobby-organ" viewBox="0 0 64 64"><use href="organos/organs.svg#medicine"></use></svg><small>MEDICINA</small></div><span class="decor d1">+</span><span class="decor d2">*</span>`
  },
  simbolos: {
    title: classicTitles.simbolos, genre: 'Velocidad', description: 'Encuentra el símbolo que coincide antes que nadie. Tus reflejos tienen la última palabra.',
    art: `<div class="disc disc-a"><b>🌵</b><b>⚡</b><b>🍉</b><b>🎈</b><b>⭐</b><b>👻</b><b>🍀</b><b>🎸</b></div><div class="disc disc-b"><b>🔥</b><b>🐙</b><b>⭐</b><b>🍄</b><b>🦋</b><b>🍋</b><b>🚀</b><b>🎯</b></div><span class="decor d1">✦</span><span class="decor d2">✧</span>`
  },
  secuencia: {
    title: classicTitles.secuencia, genre: 'Cooperativo', description: 'Conecta con tus amigos y jugad las cartas en orden ascendente. Sin hablar, sin turnos. Solo intuición.',
    art: `<div class="mind-card mind-a"><small>SINTONÍA</small><b>27</b><small>✦</small></div><div class="mind-card mind-b"><small>SINTONÍA</small><b>68</b><small>✦</small></div><span class="decor d1">✧</span><span class="decor d2">✦</span>`
  },
  stop: {
    title: 'Alto el Lápiz', genre: 'Palabras', description: 'Una letra, varias categorías y mucho ingenio. Completa todas las palabras antes que tus amigos.',
    art: `<div class="stop-paper stop-back"><b>M</b><small>LETRA DE LA RONDA</small></div><div class="stop-paper stop-front"><small>ALTO EL LÁPIZ!</small><span>Nombre <b>Mario</b></span><span>Ciudad <b>Madrid</b></span><span>Animal <b>Mono</b></span><strong>¡STOP!</strong></div><div class="stop-pencil"></div><span class="decor d1">✦</span><span class="decor d2">✎</span>`
  }
};
