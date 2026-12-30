
import { useEffect, useState } from 'react'
import './App.css'

const API_URL = 'http://localhost:5000/api/cleanup-history'
const PROJECT_API_URL = 'http://localhost:5000/api/projects'

type Technology = 'React' | '.NET' | 'PHP' | 'Python'

interface ScanResult {
  name: string
  path: string
  sizeBytes: number
}

interface CleanupHistory {
  _id: string
  projectName: string
  folderName: string
  folderPath: string
  sizeBytes: number
  deletedAt: string
}

interface Project {
  _id: string
  projectName: string
  projectPath: string
  technology: Technology
  createdAt: string
}

function App() {
  const [activePage, setActivePage] = useState('Dashboard')

  // Scanner states
  const [selectedFolders, setSelectedFolders] = useState<string[]>([])
  const [scanResults, setScanResults] = useState<ScanResult[]>([])
  const [selectedPaths, setSelectedPaths] = useState<string[]>([])
  const [isScanning, setIsScanning] = useState(false)
  const [isDeleting, setIsDeleting] = useState(false)
  const [error, setError] = useState('')
  const [successMessage, setSuccessMessage] = useState('')

  // Cleanup history states
  const [history, setHistory] = useState<CleanupHistory[]>([])
  const [isHistoryLoading, setIsHistoryLoading] = useState(false)
  const [historyError, setHistoryError] = useState('')
  const [historyMessage, setHistoryMessage] = useState('')

  // Projects states
  const [projects, setProjects] = useState<Project[]>([])
  const [technology, setTechnology] = useState<Technology>('React')
  const [isProjectsLoading, setIsProjectsLoading] = useState(false)
  const [isAddingProject, setIsAddingProject] = useState(false)
  const [projectError, setProjectError] = useState('')
  const [projectMessage, setProjectMessage] = useState('')

  const menuItems = [
    { name: 'Dashboard', icon: '⌂' },
    { name: 'My Projects', icon: '▣' },
    { name: 'Scanner', icon: '⌕' },
    { name: 'Cleanup History', icon: '◷' },
    { name: 'Settings', icon: '⚙' }
  ]

  // Format file size
  const formatSize = (bytes: number) => {
    if (!Number.isFinite(bytes) || bytes <= 0) {
      return '0 Bytes'
    }

    const units = ['Bytes', 'KB', 'MB', 'GB', 'TB']

    const index = Math.min(
      Math.floor(Math.log(bytes) / Math.log(1024)),
      units.length - 1
    )

    return `${(bytes / Math.pow(1024, index)).toFixed(2)} ${units[index]}`
  }

  // Format date
  const formatDate = (date: string) => {
    const parsedDate = new Date(date)

    if (Number.isNaN(parsedDate.getTime())) {
      return 'Invalid date'
    }

    return parsedDate.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    })
  }

  // Dashboard storage calculation
  const totalStorageSaved = history.reduce(
    (total, item) => total + Number(item.sizeBytes || 0),
    0
  )

  const totalFoundSize = scanResults.reduce(
    (total, item) => total + Number(item.sizeBytes || 0),
    0
  )

  const totalSelectedSize = scanResults
    .filter(item => selectedPaths.includes(item.path))
    .reduce(
      (total, item) => total + Number(item.sizeBytes || 0),
      0
    )

  // Load cleanup history
  const loadCleanupHistory = async () => {
    try {
      setIsHistoryLoading(true)
      setHistoryError('')

      const response = await fetch(API_URL)
      const result = await response.json()

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || 'Unable to load cleanup history.'
        )
      }

      setHistory(result.data || [])
    } catch (error) {
      console.error('History loading error:', error)

      setHistoryError(
        error instanceof Error
          ? error.message
          : 'Unable to connect to backend.'
      )
    } finally {
      setIsHistoryLoading(false)
    }
  }

  // Load saved projects
  const loadProjects = async () => {
    try {
      setIsProjectsLoading(true)
      setProjectError('')

      const response = await fetch(PROJECT_API_URL)
      const result = await response.json()

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || 'Unable to load projects.'
        )
      }

      setProjects(result.data || [])
    } catch (error) {
      console.error('Projects loading error:', error)

      setProjectError(
        error instanceof Error
          ? error.message
          : 'Unable to load projects.'
      )
    } finally {
      setIsProjectsLoading(false)
    }
  }

  // Load data when page changes
  useEffect(() => {
    if (
      activePage === 'Dashboard' ||
      activePage === 'Cleanup History'
    ) {
      void loadCleanupHistory()
    }

    if (
      activePage === 'Dashboard' ||
      activePage === 'My Projects'
    ) {
      void loadProjects()
    }
  }, [activePage])

  // Add project
  const handleAddProject = async () => {
    try {
      setProjectError('')
      setProjectMessage('')
      setIsAddingProject(true)

      const folderPaths = await window.electronAPI.selectFolder()

      if (folderPaths.length === 0) {
        return
      }

      let addedCount = 0
      const failedProjects: string[] = []

      for (const projectPath of folderPaths) {
        const projectName =
          projectPath.split(/[\\/]/).filter(Boolean).pop() || 'Project'

        try {
          const response = await fetch(PROJECT_API_URL, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json'
            },
            body: JSON.stringify({
              projectName,
              projectPath,
              technology
            })
          })

          const result = await response.json()

          if (!response.ok || !result.success) {
            failedProjects.push(
              `${projectName}: ${result.message || 'Unable to add project.'}`
            )
            continue
          }

          addedCount++
        } catch {
          failedProjects.push(
            `${projectName}: Backend connection failed.`
          )
        }
      }

      if (addedCount > 0) {
        setProjectMessage(
          `${addedCount} project(s) added successfully.`
        )
      }

      if (failedProjects.length > 0) {
        setProjectError(failedProjects.join(' | '))
      }

      await loadProjects()
    } catch (error) {
      console.error('Add project error:', error)

      setProjectError(
        error instanceof Error
          ? error.message
          : 'Unable to add project.'
      )
    } finally {
      setIsAddingProject(false)
    }
  }

  // Remove project
  const handleRemoveProject = async (id: string) => {
    const confirmed = window.confirm(
      'Remove this project from My Projects? Actual project files will not be deleted.'
    )

    if (!confirmed) return

    try {
      setProjectError('')
      setProjectMessage('')

      const response = await fetch(`${PROJECT_API_URL}/${id}`, {
        method: 'DELETE'
      })

      const result = await response.json()

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || 'Unable to remove project.'
        )
      }

      setProjects(previous =>
        previous.filter(project => project._id !== id)
      )

      setProjectMessage('Project removed successfully.')
    } catch (error) {
      console.error('Remove project error:', error)

      setProjectError(
        error instanceof Error
          ? error.message
          : 'Unable to remove project.'
      )
    }
  }

  // Open saved project in scanner
  const handleScanSavedProject = (project: Project) => {
    setSelectedFolders([project.projectPath])
    setScanResults([])
    setSelectedPaths([])
    setError('')
    setSuccessMessage('')
    setActivePage('Scanner')
  }

  // Select folders manually
  const handleSelectFolder = async () => {
    try {
      setError('')
      setSuccessMessage('')

      const folderPaths = await window.electronAPI.selectFolder()

      if (folderPaths.length > 0) {
        setSelectedFolders(folderPaths)
        setScanResults([])
        setSelectedPaths([])
      }
    } catch (error) {
      console.error('Folder selection error:', error)
      setError('Unable to select project folders.')
    }
  }

  // Scan selected projects
  const handleScanProject = async () => {
    if (selectedFolders.length === 0) {
      setError('Please select project folders first.')
      return
    }

    try {
      setIsScanning(true)
      setError('')
      setSuccessMessage('')
      setScanResults([])
      setSelectedPaths([])

      const results =
        await window.electronAPI.scanProject(selectedFolders)

      setScanResults(results)

      if (results.length === 0) {
        setSuccessMessage(
          'Scan completed. No supported cleanable folders found.'
        )
      }
    } catch (error) {
      console.error('Scan error:', error)

      setError(
        error instanceof Error
          ? error.message
          : 'Unable to scan selected projects.'
      )
    } finally {
      setIsScanning(false)
    }
  }

  // Delete selected folders
  const handleDeleteSelected = async () => {
    if (selectedPaths.length === 0) {
      setError('Please select folders to delete.')
      return
    }

    try {
      setIsDeleting(true)
      setError('')
      setSuccessMessage('')

      const result =
        await window.electronAPI.deleteSelectedFolders(selectedPaths)

      if (result.cancelled) {
        return
      }

      if (result.deletedPaths.length > 0) {
        setScanResults(previous =>
          previous.filter(
            folder => !result.deletedPaths.includes(folder.path)
          )
        )

        setSelectedPaths(previous =>
          previous.filter(
            folderPath => !result.deletedPaths.includes(folderPath)
          )
        )

        void loadCleanupHistory()
      }

      if (result.failedPaths.length > 0) {
        setError(result.message)
      } else if (result.success) {
        setSuccessMessage(result.message)
      }
    } catch (error) {
      console.error('Delete error:', error)

      setError(
        error instanceof Error
          ? error.message
          : 'Something went wrong while deleting folders.'
      )
    } finally {
      setIsDeleting(false)
    }
  }

  // Select or deselect one folder
  const handleCheckboxChange = (folderPath: string) => {
    setSelectedPaths(previous =>
      previous.includes(folderPath)
        ? previous.filter(path => path !== folderPath)
        : [...previous, folderPath]
    )
  }

  // Select all
  const handleSelectAll = () => {
    setSelectedPaths(scanResults.map(item => item.path))
  }

  // Deselect all
  const handleDeselectAll = () => {
    setSelectedPaths([])
  }

  // Delete one history record
  const handleDeleteHistory = async (id: string) => {
    const confirmed = window.confirm(
      'Are you sure you want to delete this history record?'
    )

    if (!confirmed) return

    try {
      setHistoryError('')
      setHistoryMessage('')

      const response = await fetch(`${API_URL}/${id}`, {
        method: 'DELETE'
      })

      const result = await response.json()

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || 'Unable to delete history.'
        )
      }

      setHistory(previous =>
        previous.filter(item => item._id !== id)
      )

      setHistoryMessage('History record deleted successfully.')
    } catch (error) {
      console.error('Delete history error:', error)

      setHistoryError(
        error instanceof Error
          ? error.message
          : 'Unable to delete history.'
      )
    }
  }

  // Clear all history
  const handleClearAllHistory = async () => {
    if (history.length === 0) return

    const confirmed = window.confirm(
      'Are you sure you want to clear all cleanup history records?'
    )

    if (!confirmed) return

    try {
      setHistoryError('')
      setHistoryMessage('')

      const response = await fetch(API_URL, {
        method: 'DELETE'
      })

      const result = await response.json()

      if (!response.ok || !result.success) {
        throw new Error(
          result.message || 'Unable to clear history.'
        )
      }

      setHistory([])
      setHistoryMessage('All cleanup history cleared successfully.')
    } catch (error) {
      console.error('Clear history error:', error)

      setHistoryError(
        error instanceof Error
          ? error.message
          : 'Unable to clear history.'
      )
    }
  }

  return (
    <div className="app-container">

      {/* Sidebar */}
      <aside className="sidebar">

        <div className="logo">
          <div className="logo-icon">S</div>

          <div>
            <h2>Storage Cleaner</h2>
            <span>Desktop Manager</span>
          </div>
        </div>

        <div className="menu-heading">MENU</div>

        <nav className="sidebar-menu">
          {menuItems.map(item => (
            <button
              key={item.name}
              className={
                activePage === item.name
                  ? 'menu-item active'
                  : 'menu-item'
              }
              onClick={() => setActivePage(item.name)}
            >
              <span className="menu-icon">{item.icon}</span>
              {item.name}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <div className="version">Version 1.0.0</div>
          <p>Made for Developers</p>
        </div>

      </aside>

      {/* Main content */}
      <main className="main-content">

        <header className="topbar">
          <div>
            <h3>{activePage}</h3>
            <p>Manage your development storage</p>
          </div>

          <div className="profile">
            <div className="profile-avatar">U</div>
            <span>My Computer</span>
          </div>
        </header>

        {/* Dashboard */}
        {activePage === 'Dashboard' && (
          <div className="dashboard">

            <section className="welcome-banner">
              <div>
                <span className="welcome-label">
                  STORAGE MANAGEMENT
                </span>

                <h1>Clean your workspace.</h1>

                <p>
                  Find unnecessary development files and
                  free up valuable disk space.
                </p>

                <button
                  className="primary-button"
                  onClick={() => setActivePage('Scanner')}
                >
                  Start Scanning →
                </button>
              </div>

              <div className="banner-icon">⌘</div>
            </section>

            <section className="stats-section">
              <div className="section-heading">
                <h2>Overview</h2>
                <span>Your storage summary</span>
              </div>

              <div className="stats-grid">

                <div className="stat-card">
                  <div className="stat-icon blue">▣</div>
                  <p>Total Projects</p>
                  <h2>{projects.length}</h2>
                  <span>Saved projects</span>
                </div>

                <div className="stat-card">
                  <div className="stat-icon orange">▤</div>
                  <p>Storage Found</p>
                  <h2>{formatSize(totalFoundSize)}</h2>
                  <span>Latest scan</span>
                </div>

                <div className="stat-card">
                  <div className="stat-icon green">✓</div>
                  <p>Storage Saved</p>
                  <h2>{formatSize(totalStorageSaved)}</h2>
                  <span>Recorded cleanup size</span>
                </div>

              </div>
            </section>

            <section className="how-section">
              <div className="section-heading">
                <h2>How it works</h2>
                <span>Three simple steps</span>
              </div>

              <div className="steps-grid">

                <div className="step-card">
                  <div className="step-number">01</div>
                  <h3>Select Projects</h3>
                  <p>
                    Choose folders containing your development projects.
                  </p>
                </div>

                <div className="step-card">
                  <div className="step-number">02</div>
                  <h3>Scan Files</h3>
                  <p>
                    Find unnecessary development files.
                  </p>
                </div>

                <div className="step-card">
                  <div className="step-number">03</div>
                  <h3>Clean Storage</h3>
                  <p>
                    Select unwanted folders and recover disk space.
                  </p>
                </div>

              </div>
            </section>

          </div>
        )}

        {/* My Projects */}
        {activePage === 'My Projects' && (
          <div className="dashboard">

            <section className="welcome-banner">
              <div>
                <span className="welcome-label">
                  PROJECT MANAGEMENT
                </span>

                <h1>Manage your projects.</h1>

                <p>
                  Save your projects and organize them by technology.
                </p>

                <label
                  htmlFor="technology"
                  style={{
                    display: 'block',
                    marginTop: '20px',
                    marginBottom: '8px'
                  }}
                >
                  Select Technology
                </label>

                <select
                  id="technology"
                  value={technology}
                  onChange={event =>
                    setTechnology(event.target.value as Technology)
                  }
                  style={{
                    padding: '12px',
                    minWidth: '220px',
                    borderRadius: '8px'
                  }}
                >
                  <option value="React">React / Node.js</option>
                  <option value=".NET">.NET</option>
                  <option value="PHP">PHP</option>
                  <option value="Python">Python</option>
                </select>

                <br />

                <button
                  className="primary-button"
                  onClick={handleAddProject}
                  disabled={isAddingProject}
                  style={{ marginTop: '15px' }}
                >
                  {isAddingProject
                    ? 'Adding Project...'
                    : '+ Add Project Folder'}
                </button>
              </div>

              <div className="banner-icon">▣</div>
            </section>

            <section className="stats-section">

              <div className="section-heading">
                <h2>My Projects</h2>
                <span>{projects.length} projects saved</span>
              </div>

              {projectError && (
                <p style={{ color: 'red', marginBottom: '15px' }}>
                  {projectError}
                </p>
              )}

              {projectMessage && (
                <div className="success-message">
                  {projectMessage}
                </div>
              )}

              {isProjectsLoading ? (
                <div className="stat-card">
                  <p>Loading projects...</p>
                </div>
              ) : projects.length === 0 ? (
                <div className="stat-card">
                  <h3>No projects added yet.</h3>
                  <p>
                    Select a technology and add your first project.
                  </p>
                </div>
              ) : (
                <div className="stats-grid">

                  {projects.map(project => (
                    <div className="stat-card" key={project._id}>

                      <div className="stat-icon blue">▣</div>

                      <h3>{project.projectName}</h3>

                      <p>
                        <strong>Technology:</strong> {project.technology}
                      </p>

                      <p
                        style={{
                          wordBreak: 'break-all',
                          fontSize: '13px'
                        }}
                      >
                        {project.projectPath}
                      </p>

                      <div
                        style={{
                          display: 'flex',
                          gap: '8px',
                          flexWrap: 'wrap',
                          marginTop: '15px'
                        }}
                      >
                        <button
                          className="primary-button"
                          onClick={() => handleScanSavedProject(project)}
                        >
                          Scan Project
                        </button>

                        <button
                          className="delete-button"
                          onClick={() => handleRemoveProject(project._id)}
                        >
                          Remove
                        </button>
                      </div>

                    </div>
                  ))}

                </div>
              )}

            </section>
          </div>
        )}

        {/* Scanner */}
        {activePage === 'Scanner' && (
          <div className="dashboard">

            <section className="welcome-banner">
              <div>
                <span className="welcome-label">
                  PROJECT SCANNER
                </span>

                <h1>Scan your projects.</h1>

                <p>
                  Find unnecessary development folders and
                  check how much storage they use.
                </p>

                <button
                  className="primary-button"
                  onClick={handleSelectFolder}
                >
                  Select Project Folders
                </button>

                <button
                  className="primary-button"
                  onClick={handleScanProject}
                  disabled={selectedFolders.length === 0 || isScanning}
                  style={{ marginLeft: '10px', marginTop: '10px' }}
                >
                  {isScanning ? 'Scanning...' : 'Scan Projects'}
                </button>
              </div>

              <div className="banner-icon">⌕</div>
            </section>

            {selectedFolders.length > 0 && (
              <div style={{ marginTop: '25px' }}>
                <h3>
                  Selected Projects ({selectedFolders.length})
                </h3>

                {selectedFolders.map((folder, index) => (
                  <p
                    key={index}
                    style={{ wordBreak: 'break-all' }}
                  >
                    {index + 1}. {folder}
                  </p>
                ))}
              </div>
            )}

            {error && (
              <p style={{ color: 'red', marginTop: '20px' }}>
                {error}
              </p>
            )}

            {successMessage && (
              <div className="success-message">
                {successMessage}
              </div>
            )}

            <section className="stats-section">

              <div className="section-heading">
                <h2>Scan Results</h2>
                <span>{scanResults.length} folders found</span>
              </div>

              <div className="stat-card">

                {isScanning ? (
                  <p>Scanning project folders, please wait...</p>
                ) : scanResults.length === 0 ? (
                  <p>
                    No results yet. Select project folders and click Scan Projects.
                  </p>
                ) : (
                  <div style={{ overflowX: 'auto' }}>

                    <div
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: '12px',
                        marginBottom: '20px'
                      }}
                    >
                      <div>
                        <h3>
                          Selected: {selectedPaths.length} / {scanResults.length}
                        </h3>

                        <p>
                          Total Found: {formatSize(totalFoundSize)}
                        </p>

                        <p>
                          Total Selected: {formatSize(totalSelectedSize)}
                        </p>
                      </div>

                      <div
                        style={{
                          display: 'flex',
                          gap: '10px',
                          flexWrap: 'wrap'
                        }}
                      >
                        <button
                          className="primary-button"
                          onClick={handleSelectAll}
                        >
                          Select All
                        </button>

                        <button
                          className="primary-button"
                          onClick={handleDeselectAll}
                        >
                          Deselect All
                        </button>

                        <button
                          className="delete-button"
                          onClick={handleDeleteSelected}
                          disabled={selectedPaths.length === 0 || isDeleting}
                        >
                          {isDeleting
                            ? 'Deleting...'
                            : `Delete Selected (${selectedPaths.length})`}
                        </button>
                      </div>
                    </div>

                    <table
                      style={{
                        width: '100%',
                        borderCollapse: 'collapse',
                        textAlign: 'left'
                      }}
                    >
                      <thead>
                        <tr>
                          <th style={{ padding: '12px' }}>Select</th>
                          <th style={{ padding: '12px' }}>Folder Name</th>
                          <th style={{ padding: '12px' }}>Folder Path</th>
                          <th style={{ padding: '12px' }}>Size</th>
                        </tr>
                      </thead>

                      <tbody>
                        {scanResults.map(item => (
                          <tr key={item.path}>

                            <td style={{ padding: '12px', borderTop: '1px solid #eee' }}>
                              <input
                                type="checkbox"
                                checked={selectedPaths.includes(item.path)}
                                onChange={() => handleCheckboxChange(item.path)}
                              />
                            </td>

                            <td style={{ padding: '12px', borderTop: '1px solid #eee' }}>
                              {item.name}
                            </td>

                            <td
                              style={{
                                padding: '12px',
                                borderTop: '1px solid #eee',
                                wordBreak: 'break-all'
                              }}
                            >
                              {item.path}
                            </td>

                            <td style={{ padding: '12px', borderTop: '1px solid #eee' }}>
                              {formatSize(Number(item.sizeBytes))}
                            </td>

                          </tr>
                        ))}
                      </tbody>
                    </table>

                  </div>
                )}

              </div>
            </section>
          </div>
        )}

        {/* Cleanup History */}
        {activePage === 'Cleanup History' && (
          <div className="dashboard">

            <section className="welcome-banner">
              <div>
                <span className="welcome-label">
                  CLEANUP RECORDS
                </span>

                <h1>Your cleanup history.</h1>

                <p>
                  View deleted folders and recovered storage.
                </p>

                <button
                  className="primary-button"
                  onClick={loadCleanupHistory}
                  disabled={isHistoryLoading}
                >
                  {isHistoryLoading ? 'Refreshing...' : '↻ Refresh History'}
                </button>
              </div>

              <div className="banner-icon">◷</div>
            </section>

            <section className="stats-section">

              <div className="section-heading">
                <h2>Cleanup Records</h2>
                <span>{history.length} records found</span>
              </div>

              <div className="stat-card">

                <div
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '15px',
                    marginBottom: '20px'
                  }}
                >
                  <div>
                    <h3>Total Storage Saved</h3>
                    <h2>{formatSize(totalStorageSaved)}</h2>
                  </div>

                  <button
                    className="delete-button"
                    onClick={handleClearAllHistory}
                    disabled={history.length === 0 || isHistoryLoading}
                  >
                    Clear All History
                  </button>
                </div>

                {historyError && (
                  <p style={{ color: 'red', marginBottom: '15px' }}>
                    {historyError}
                  </p>
                )}

                {historyMessage && (
                  <div className="success-message">
                    {historyMessage}
                  </div>
                )}

                {isHistoryLoading ? (
                  <p>Loading cleanup history...</p>
                ) : history.length === 0 ? (
                  <div style={{ padding: '35px 10px', textAlign: 'center' }}>
                    <h3>No Cleanup History Found</h3>
                    <p>
                      Deleted folders will appear here after cleanup.
                    </p>
                  </div>
                ) : (
                  <div style={{ overflowX: 'auto' }}>
                    <table
                      style={{
                        width: '100%',
                        borderCollapse: 'collapse',
                        textAlign: 'left'
                      }}
                    >
                      <thead>
                        <tr>
                          <th style={{ padding: '12px' }}>Project</th>
                          <th style={{ padding: '12px' }}>Folder</th>
                          <th style={{ padding: '12px' }}>Folder Path</th>
                          <th style={{ padding: '12px' }}>Size Saved</th>
                          <th style={{ padding: '12px' }}>Deleted At</th>
                          <th style={{ padding: '12px' }}>Action</th>
                        </tr>
                      </thead>

                      <tbody>
                        {history.map(item => (
                          <tr key={item._id}>

                            <td style={{ padding: '12px', borderTop: '1px solid #eee' }}>
                              {item.projectName}
                            </td>

                            <td style={{ padding: '12px', borderTop: '1px solid #eee' }}>
                              {item.folderName}
                            </td>

                            <td
                              style={{
                                padding: '12px',
                                borderTop: '1px solid #eee',
                                wordBreak: 'break-all',
                                minWidth: '220px'
                              }}
                            >
                              {item.folderPath}
                            </td>

                            <td style={{ padding: '12px', borderTop: '1px solid #eee' }}>
                              {formatSize(Number(item.sizeBytes))}
                            </td>

                            <td
                              style={{
                                padding: '12px',
                                borderTop: '1px solid #eee',
                                whiteSpace: 'nowrap'
                              }}
                            >
                              {formatDate(item.deletedAt)}
                            </td>

                            <td style={{ padding: '12px', borderTop: '1px solid #eee' }}>
                              <button
                                className="delete-button"
                                onClick={() => handleDeleteHistory(item._id)}
                              >
                                Delete
                              </button>
                            </td>

                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}

              </div>
            </section>
          </div>
        )}

        {/* Settings */}
        {activePage === 'Settings' && (
          <div className="placeholder-page">
            <div className="placeholder-icon">⚙</div>
            <h2>Settings</h2>
            <p>
              Settings features will be added in the next development step.
            </p>
            <button
              className="primary-button"
              onClick={() => setActivePage('Dashboard')}
            >
              Back to Dashboard
            </button>
          </div>
        )}

      </main>
    </div>
  )
}

export default App
