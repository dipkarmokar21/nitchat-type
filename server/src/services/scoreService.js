import prisma from '../config/db.js';

export async function saveScore({ id, player_name, track_title, wpm, accuracy, score, max_combo, mode }) {
  await prisma.$executeRaw`
    INSERT INTO lyrics_typing.scores (id, player_name, track_title, wpm, accuracy, score, max_combo, mode)
    VALUES (${id}::uuid, ${player_name}, ${track_title}, ${wpm}::int, ${accuracy}::int,
            ${score}::int, ${max_combo}::int, ${mode})
    ON CONFLICT (id) DO NOTHING
  `;
  return { id };
}

export function getLeaderboard() {
  return prisma.$queryRaw`
    SELECT id, player_name, track_title, wpm, accuracy, mode
    FROM lyrics_typing.scores
    ORDER BY wpm DESC, accuracy DESC, created_at, id
    LIMIT 20
  `;
}
