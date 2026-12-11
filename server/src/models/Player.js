import mongoose from 'mongoose';

const playerSchema = new mongoose.Schema(
  {
    gameId: {
      type: String,
      required: true,
      index: true,
    },
    playerToken: {
      type: String,
      required: true,
    },
    nickname: {
      type: String,
      required: true,
      trim: true,
      maxlength: 24,
    },
    nicknameLower: {
      type: String,
      required: true,
      lowercase: true,
      trim: true,
    },
    score: {
      type: Number,
      default: 0,
      min: 0,
    },
    correctCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    streak: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalResponseMs: {
      type: Number,
      default: 0,
      min: 0,
    },
    isConnected: {
      type: Boolean,
      default: true,
    },
    lastSeenAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

// Guarantees stable reconnection per game via playerToken
playerSchema.index({ gameId: 1, playerToken: 1 }, { unique: true });
// Prevents duplicate nicknames in the same room
playerSchema.index({ gameId: 1, nicknameLower: 1 }, { unique: true });
// Supports fast leaderboard queries
playerSchema.index({ gameId: 1, score: -1, totalResponseMs: 1 });

export const Player = mongoose.model('Player', playerSchema);
