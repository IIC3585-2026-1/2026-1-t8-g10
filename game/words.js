export const PACKS = {
  chile: {
    id: "chile",
    name: "Chile",
    flag: "🇨🇱",
    words: [
      "empanada", "completo", "sopaipilla", "terremoto", "mote con huesillo",
      "marraqueta", "pebre", "choripán", "anticucho", "manjar", "alfajor",
      "piscola", "palta", "cordillera", "Valparaíso", "ascensor", "moai",
      "Torres del Paine", "fonda", "paradero", "cueca", "volantín", "copihue",
      "cóndor", "micro", "metro", "bombero", "minero",
    ],
  },

  espanol: {
    id: "espanol",
    name: "Español genérico",
    flag: "🌎",
    words: [
      "perro", "gato", "elefante", "jirafa", "tortuga", "pulpo", "caballo",
      "tiburón", "mariposa", "abeja", "araña", "serpiente", "pingüino",
      "delfín", "cocodrilo", "ratón", "conejo", "oso", "león", "búho",
      "pizza", "hamburguesa", "helado", "manzana", "plátano", "sandía",
      "pastel", "huevo", "queso", "zanahoria", "café", "donut",
      "silla", "mesa", "lámpara", "teléfono", "computador", "libro", "reloj",
      "paraguas", "tijeras", "llave", "martillo", "guitarra", "tambor",
      "pelota", "globo", "cohete", "robot", "ancla", "candado", "brújula",
      "sol", "luna", "estrella", "montaña", "volcán", "isla", "arcoíris",
      "árbol", "flor", "cactus", "playa", "puente", "castillo", "faro",
      "auto", "avión", "barco", "bicicleta", "tren", "helicóptero", "submarino",
      "dormir", "correr", "bailar", "nadar", "fantasma", "dragón", "pirata",
      "astronauta", "payaso", "esqueleto",
    ],
  },
};

PACKS.mix = {
  id: "mix",
  name: "Mix (Chile + genérico)",
  flag: "🎲",
  words: [...PACKS.chile.words, ...PACKS.espanol.words],
};

export function pickWords(packId, count) {
  const pack = PACKS[packId] ?? PACKS.chile;
  const pool = [...pack.words];
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  return pool.slice(0, Math.min(count, pool.length));
}

export function packList() {
  return Object.values(PACKS).map(({ id, name, flag, words }) => ({
    id, name, flag, count: words.length,
  }));
}
