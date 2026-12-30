
const mongoose = require('mongoose')

const cleanupHistorySchema = new mongoose.Schema(
  {
    projectName: {
      type: String,
      required: true,
      trim: true
    },

    folderName: {
      type: String,
      required: true,
      default: 'node_modules'
    },

    folderPath: {
      type: String,
      required: true
    },

    sizeBytes: {
      type: Number,
      required: true,
      min: 0
    },

    deletedAt: {
      type: Date,
      default: Date.now
    }
  },
  {
    timestamps: true
  }
)

// Automatically delete records older than 30 days
cleanupHistorySchema.index(
  { deletedAt: 1 },
  { expireAfterSeconds: 30 * 24 * 60 * 60 }
)

module.exports = mongoose.model(
  'CleanupHistory',
  cleanupHistorySchema
)
