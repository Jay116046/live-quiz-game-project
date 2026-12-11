import mongoose from 'mongoose';

const gameSessionSchema = new mongoose.Schema(
  {
    roomCode: {
      type: String,
      required: true,
      unique: true,
      uppercase: true,
      trim: true,
      index: true,
    },
    quizId: {
      type: String,
      required: true,
      index: true,
    },
    quizTitle: {
      type: String,
      required: true,
    },
    hostToken: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: ['LOBBY', 'QUESTION_ACTIVE', 'QUESTION_REVEAL', 'FINISHED'],
      default: 'LOBBY',
    },
    currentQuestionIndex: {
      type: Number,
      default: -1,
    },
    questionStartedAt: {
      type: Number,
      default: null,
    },
    questionExpiresAt: {
      type: Number,
      default: null,
    },
    finishedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

export const GameSession = mongoose.model('GameSession', gameSessionSchema);
