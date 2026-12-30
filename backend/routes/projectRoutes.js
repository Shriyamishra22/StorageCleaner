
const express = require('express')
const router = express.Router()
const Project = require('../models/Project')

// GET all projects
router.get('/', async (req, res) => {
  try {
    const projects = await Project.find().sort({ createdAt: -1 })

    res.json({
      success: true,
      count: projects.length,
      data: projects
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
})

// ADD project
router.post('/', async (req, res) => {
  try {
    const { projectName, projectPath, technology } = req.body

    if (!projectName || !projectPath || !technology) {
      return res.status(400).json({
        success: false,
        message: 'Project name, path and technology are required.'
      })
    }

    const existingProject = await Project.findOne({ path: projectPath })

    if (existingProject) {
      return res.status(409).json({
        success: false,
        message: 'This project is already added.'
      })
    }

    const project = await Project.create({
      name: projectName,
      path: projectPath,
      technology
    })

    res.status(201).json({
      success: true,
      message: 'Project added successfully.',
      data: project
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
})

// DELETE project
router.delete('/:id', async (req, res) => {
  try {
    const project = await Project.findByIdAndDelete(req.params.id)

    if (!project) {
      return res.status(404).json({
        success: false,
        message: 'Project not found.'
      })
    }

    res.json({
      success: true,
      message: 'Project removed successfully.'
    })
  } catch (error) {
    res.status(500).json({
      success: false,
      message: error.message
    })
  }
})

module.exports = router
