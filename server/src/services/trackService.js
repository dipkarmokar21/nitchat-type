import prisma from '../config/db.js';

export function getAllTracks() {
  return prisma.$queryRaw`
    SELECT id, title, artist, tag, youtube_id AS "youtubeId", lines
    FROM lyrics_typing.tracks
    ORDER BY created_at DESC, id
    LIMIT 100
  `;
}

export async function createTrack({ title, artist, youtubeId, lines }) {
  const tag = youtubeId ? 'Custom + YT' : 'Custom';
  const [track] = await prisma.$queryRaw`
    INSERT INTO lyrics_typing.tracks (title, artist, tag, youtube_id, lines)
    VALUES (${title}, ${artist}, ${tag}, ${youtubeId}, ${JSON.stringify(lines)}::jsonb)
    RETURNING id, title, artist, tag, youtube_id AS "youtubeId", lines
  `;
  return track;
}
