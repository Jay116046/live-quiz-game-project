import mongoose from 'mongoose';

const questionSchema = new mongoose.Schema(
  {
    prompt: {
      type: String,
      required: true,
      trim: true,
      maxlength: 280,
    },
    options: {
      type: [String],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 2 && arr.length <= 4,
        message: 'Each question must have between 2 and 4 options.',
      },
    },
    correctIndex: {
      type: Number,
      required: true,
      min: 0,
      max: 3,
    },
    durationSec: {
      type: Number,
      default: 10,
      min: 5,
      max: 60,
    },
  },
  { _id: false }
);

const quizSchema = new mongoose.Schema(
  {
    title: {
      type: String,
      required: true,
      trim: true,
      maxlength: 120,
    },
    description: {
      type: String,
      default: '',
      trim: true,
      maxlength: 300,
    },
    category: {
      type: String,
      default: 'General Knowledge',
      trim: true,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    questions: {
      type: [questionSchema],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 1,
        message: 'A quiz must contain at least one question.',
      },
    },
  },
  { timestamps: true }
);

export const Quiz = mongoose.model('Quiz', quizSchema);
