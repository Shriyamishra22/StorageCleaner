
const express = require('express')
const router = express.Router()

const CleanupHistory = require('../models/CleanupHistory')

// Save cleanup history
router.post('/', async (req, res) => {
  try {
    const { projectName, folderName, folderPath, sizeBytes } = req.body

    const history = await CleanupHistory.create({
      projectName,
      folderName,
      folderPath,
      sizeBytes
    })

    res.status(201).json({
      success: true,
      message: 'Cleanup history saved successfully',
      data: history
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
})

// Get all cleanup history
router.get('/', async (req, res) => {
  try {
    const history = await CleanupHistory.find().sort({
      deletedAt: -1
    })

    res.json({
      success: true,
      count: history.length,
      data: history
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
})

// Delete one history record
router.delete('/:id', async (req, res) => {
  try {
    const history = await CleanupHistory.findByIdAndDelete(req.params.id)

    if (!history) {
      return res.status(404).json({
        success: false,
        message: 'History not found'
      })
    }

    res.json({
      success: true,
      message: 'History deleted successfully'
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
})

// Clear all history
router.delete('/', async (req, res) => {
  try {
    await CleanupHistory.deleteMany({})

    res.json({
      success: true,
      message: 'All cleanup history deleted successfully'
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
})

module.exports = router
