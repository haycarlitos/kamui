// The cards in the hero tunnel. The first four are games already on Starknet; the rest are genres a
// studio could bring. Every video is a public YouTube trailer or gameplay recording for now, to be
// replaced by Kamui's own renders. The thumbnail comes from YouTube's image host.
export type Game = {
  id: string;
  title: string;
  genre: string;
  onStarknet: boolean;
  youtube: string;
};

export const GAMES: Game[] = [
  { id: 'eternum', title: 'Eternum', genre: 'Strategy MMO', onStarknet: true, youtube: 'FHh0hweA0NM' },
  { id: 'loot-survivor', title: 'Loot Survivor', genre: 'Dungeon crawler', onStarknet: true, youtube: 'Dz0jMF3yMtE' },
  { id: 'influence', title: 'Influence', genre: 'Space MMO', onStarknet: true, youtube: 'tH7oOoOC_4w' },
  { id: 'roll-your-own', title: 'Roll Your Own', genre: 'Tycoon', onStarknet: true, youtube: '3tN4INh2ANU' },
  { id: 'deckbuilder', title: 'Deckbuilder', genre: 'Roguelike cards', onStarknet: false, youtube: 'C86jK6s5c6I' },
  { id: 'survivors', title: 'Bullet heaven', genre: 'Arcade survival', onStarknet: false, youtube: 'bYb-tJCKLcI' },
  { id: 'rally', title: 'Rally', genre: 'Racing', onStarknet: false, youtube: 'rQDq59aNRyU' },
  { id: 'farm', title: 'Farm life', genre: 'Life sim', onStarknet: false, youtube: 'ot7uXNQskhs' },
];

export const thumbnail = (game: Game) => `https://img.youtube.com/vi/${game.youtube}/maxresdefault.jpg`;
export const embed = (game: Game) => `https://www.youtube-nocookie.com/embed/${game.youtube}?autoplay=1&rel=0`;
