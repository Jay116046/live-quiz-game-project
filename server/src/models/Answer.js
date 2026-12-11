import mongoose from 'mongoose';

const answerSchema = new mongoose.Schema(
  {
    gameId: {
      type: String,
      required: true,
      index: true,
    },
    questionIndex: {
      type: Number,
      required: true,
      min: 0,
    },
    playerId: {
      type: String,
      required: true,
    },
    selectedIndex: {
      type: Number,
      required: true,
      min: 0,
      max: 3,
    },
    isCorrect: {
      type: Boolean,
      required: true,
    },
    pointsAwarded: {
      type: Number,
      required: true,
      min: 0,
    },
    elapsedMs: {
      type: Number,
      required: true,
      min: 0,
    },
    submittedAt: {
      type: Number,
      required: true,
    },
  },
  { timestamps: true }
);

// Database-level guarantee: a player can submit at most ONE answer per question per game
answerSchema.index({ gameId: 1, questionIndex: 1, playerId: 1 }, { unique: true });

export const Answer = mongoose.model('Answer', answerSchema);
