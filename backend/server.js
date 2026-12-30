
require('dotenv').config()

const express = require('express')
const cors = require('cors')
const connectDB = require('./config/db')
const cleanupRoutes = require('./routes/cleanupRoutes')
const projectRoutes = require('./routes/projectRoutes')

const app = express()

app.use(cors())
app.use(express.json())

app.get('/', (req, res) => {
  res.json({
    success: true,
    message: 'Storage Cleaner Backend is Running'
  })
})

app.use('/api/cleanup-history', cleanupRoutes)
app.use('/api/projects', projectRoutes)

const startServer = async () => {
  await connectDB()

  const PORT = process.env.PORT || 5000

  app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`)
  })
}

startServer()
