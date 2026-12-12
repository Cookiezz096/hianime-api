import { load } from 'cheerio';
import { animeNumId, siteAjax } from '../fetch';
import { validationError } from '../utils/errors';

export interface Episode {
  title: string | null;
  alternativeTitle: string | null;
  id: string | null;
  isFiller: boolean;
  episodeNumber: number;
  sub: boolean;
  dub: boolean;
  embedId: string | null;
  aniId: string | null;
  malId: string | null;
  fxSub: string | null;
  fxDub: string | null;
}

export interface EpisodeJson {
  id?: string | number;
  number?: number;
  titles?: { en?: string; romaji?: string; ja?: string };
  title?: string | null;
  alternativeTitle?: string | null;
  sub?: boolean;
  dub?: boolean;
  embed_id?: string | number;
  ani?: string;
  mal?: string;
  filler?: boolean;
  flixera?: { sub?: string; dub?: string };
}

interface EpisodesAjaxResponse {
  status?: number;
  success?: boolean;
  result?: string;
  episodes?: EpisodeJson[];
}

/** Older JSON format: { success, episodes: [...] }. Kept as a fallback. */
export const extractEpisodes = (episodes: EpisodeJson[]): Episode[] => {
  if (!Array.isArray(episodes)) return [];
  return episodes.map((ep, i) => {
    const num = typeof ep.number === 'number' ? ep.number : i + 1;
    const title = ep.titles?.en || (typeof ep.title === 'string' ? ep.title : null) || null;
    const alternativeTitle =
      ep.titles?.romaji ||
      ep.titles?.ja ||
      (typeof ep.alternativeTitle === 'string' ? ep.alternativeTitle : null) ||
      null;
    return {
      title,
      alternativeTitle,
      id: ep.id !== undefined && ep.id !== null ? String(ep.id) : null,
      isFiller: Boolean(ep.filler),
      episodeNumber: num,
      sub: Boolean(ep.sub),
      dub: Boolean(ep.dub),
      embedId: ep.embed_id !== undefined && ep.embed_id !== null ? String(ep.embed_id) : null,
      aniId: ep.ani || null,
      malId: ep.mal || null,
      fxSub: ep.flixera?.sub || null,
      fxDub: ep.flixera?.dub || null,
    };
  });
};

/** Current format: { status: 200, result: "<div class='ep-list-wrap'>...<a class='ep-item' ...>" } */
export const extractEpisodesFromHtml = (html: string): Episode[] => {
  const $ = load(html);
  const episodes: Episode[] = [];
  $('a.ep-item').each((i, el) => {
    const link = $(el);
    const name = link.find('.ep-name');
    const number = Number(link.attr('data-number'));
    episodes.push({
      title: name.attr('data-title') || link.attr('title') || name.text().trim() || null,
      alternativeTitle: name.attr('data-alternativetitle') || name.attr('data-jname') || null,
      id: link.attr('data-id') || null,
      // The HTML seen so far has no filler marker, so this stays false.
      isFiller: false,
      episodeNumber: Number.isFinite(number) && number > 0 ? number : i + 1,
      sub: link.attr('data-sub') === '1',
      dub: link.attr('data-dub') === '1',
      // The HTML seen so far has no embed, AniList, MAL or flixera ids.
      embedId: null,
      aniId: null,
      malId: null,
      fxSub: null,
      fxDub: null,
    });
  });
  return episodes;
};

export const getEpisodes = async (id: string): Promise<Episode[]> => {
  let data: EpisodesAjaxResponse;
  try {
    data = await siteAjax<EpisodesAjaxResponse>(
      '/ajax/episodes?animeId=' + encodeURIComponent(animeNumId(id)),
      '/watch/' + id + '?ep=1'
    );
  } catch (err: unknown) {
    throw new validationError(err instanceof Error ? err.message : 'make sure the id is correct', {
      validIdEX: 'one-piece-12',
    });
  }

  if (typeof data.result === 'string') {
    const list = extractEpisodesFromHtml(data.result);
    if (list.length > 0) return list;
  }
  if (Array.isArray(data.episodes)) {
    return extractEpisodes(data.episodes);
  }
  throw new validationError('make sure the id is correct', { validIdEX: 'one-piece-12' });
};