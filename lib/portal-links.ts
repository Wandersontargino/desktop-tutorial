// Links de produções da CoopSun já publicados e verificados (o hub da
// home). Qualquer seção do Portal que ligue para uma produção da CoopSun
// (estudo, notícias, produtos) só pode usar links desta lista — nunca um
// link inventado ou não conferido. O Reel "7 coisas que uma IA faz pela
// CoopSun" entrou em 14/12/2026, depois da publicação confirmada às 18:00.
export const VERIFIED_HUB_LINKS=[
 {kind:'YouTube · vídeo longo',date:'14/12/2026',title:'Fio B a 75% em 2027: quanto sobra da sua economia com solar?',url:'https://youtu.be/rLj50jEUB6I'},
 {kind:'Instagram · Reel',date:'13/12/2026',title:'Ar ligado 24h: quantas placas?',url:'https://www.instagram.com/reel/Dgmx9LDTfZn/'},
 {kind:'YouTube · Short',date:'13/12/2026',title:'Ar-condicionado ligado 24h: quantas placas solares precisa?',url:'https://youtube.com/shorts/IM5qRTzRz50'},
 {kind:'Facebook · Reel',date:'14/12/2026',title:'Ar ligado 24h: quantas placas seguram essa conta?',url:'https://www.facebook.com/reel/2038506273503100'},
 {kind:'Instagram · Reel',date:'14/12/2026',title:'Curiosidades: R$ 9,55 por mês para ficar desligado',url:'https://www.instagram.com/reel/Dg7ueY_AiEh/'},
 {kind:'Instagram · Carrossel',date:'14/12/2026',title:'Prova real: a conta antes e depois do solar',url:'https://www.instagram.com/p/Dg71mFSkRLb/'},
 {kind:'Instagram · Reel',date:'14/12/2026',title:'7 coisas que uma IA faz pela CoopSun',url:'https://www.instagram.com/reel/Dg4xhuVsPpJ/'},
] as const;

export const VERIFIED_HUB_URLS:Set<string>=new Set(VERIFIED_HUB_LINKS.map(l=>l.url));

export const COOPSUN_PROFILES=[
 {label:'@coopsunenergiasolar',url:'https://www.instagram.com/coopsunenergiasolar/'},
 {label:'@curiosidadesdeenergia',url:'https://www.instagram.com/curiosidadesdeenergia/'},
 {label:'@wanderson.targino',url:'https://www.instagram.com/wanderson.targino/'},
] as const;
