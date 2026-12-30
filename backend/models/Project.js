
const mongoose = require('mongoose')

const projectSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true
    },
    path: {
      type: String,
      required: true,
      trim: true,
      unique: true
    },
    technology: {
      type: String,
      required: true,
      enum: ['React', '.NET', 'PHP', 'Python']
    }
  },
  {
    timestamps: true
  }
)

module.exports = mongoose.model('Project', projectSchema)
