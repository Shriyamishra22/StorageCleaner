
import {
  app,
  BrowserWindow,
  dialog,
  ipcMain
} from 'electron'

import { fileURLToPath } from 'node:url'
import path from 'node:path'

import {
  readdir,
  stat,
  lstat,
  realpath,
  rm
} from 'node:fs/promises'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

process.env.APP_ROOT = path.join(__dirname, '..')

export const VITE_DEV_SERVER_URL = process.env['VITE_DEV_SERVER_URL']
export const MAIN_DIST = path.join(process.env.APP_ROOT, 'dist-electron')
export const RENDERER_DIST = path.join(process.env.APP_ROOT, 'dist')

process.env.VITE_PUBLIC = VITE_DEV_SERVER_URL
  ? path.join(process.env.APP_ROOT, 'public')
  : RENDERER_DIST

let win: BrowserWindow | null

const BACKEND_URL = 'http://localhost:5000'

// Allowed folders for each technology
const TECHNOLOGY_FOLDERS: Record<string, string[]> = {
  node: ['node_modules'],
  dotnet: ['bin', 'obj'],
  php: ['vendor'],
  python: [
    '__pycache__',
    '.pytest_cache',
    '.mypy_cache',
    '.ruff_cache'
  ]
}

interface ScanResult {
  name: string
  path: string
  sizeBytes: number
}

interface ScannedFolder {
  rootPath: string
  folderName: string
}

const lastScanResults = new Map<string, ScannedFolder>()

// Calculate folder size
async function getFolderSize(folderPath: string): Promise<number> {
  let totalSize = 0

  try {
    const items = await readdir(folderPath, {
      withFileTypes: true
    })

    for (const item of items) {
      const itemPath = path.join(folderPath, item.name)

      try {
        if (item.isDirectory()) {
          totalSize += await getFolderSize(itemPath)
        } else if (item.isFile()) {
          const fileInfo = await stat(itemPath)
          totalSize += fileInfo.size
        }
      } catch {
        // Ignore inaccessible files
      }
    }
  } catch {
    // Ignore inaccessible folders
  }

  return totalSize
}

// Detect technologies using project root files
async function detectTechnologies(projectPath: string): Promise<string[]> {
  const items = await readdir(projectPath, {
    withFileTypes: true
  })

  const fileNames = items
    .filter(item => item.isFile())
    .map(item => item.name.toLowerCase())

  const technologies: string[] = []

  if (fileNames.includes('package.json')) {
    technologies.push('node')
  }

  if (
    fileNames.some(
      name =>
        name.endsWith('.csproj') ||
        name.endsWith('.sln') ||
        name.endsWith('.slnx')
    )
  ) {
    technologies.push('dotnet')
  }

  if (fileNames.includes('composer.json')) {
    technologies.push('php')
  }

  if (
    fileNames.includes('pyproject.toml') ||
    fileNames.includes('setup.py') ||
    fileNames.includes('requirements.txt') ||
    fileNames.includes('pipfile')
  ) {
    technologies.push('python')
  }

  return technologies
}

function getTechnologyKey(technology?: string): string | null {
  const technologyMap: Record<string, string> = {
    React: 'node',
    '.NET': 'dotnet',
    PHP: 'php',
    Python: 'python'
  }

  if (!technology) {
    return null
  }

  return technologyMap[technology] || null
}



// Scan selected project
async function scanProject(projectPath: string): Promise<ScanResult[]> {
  const results: ScanResult[] = []

  const folderInfo = await stat(projectPath)

  if (!folderInfo.isDirectory()) {
    throw new Error('Selected path is not a folder')
  }

  const technologies = await detectTechnologies(projectPath)

  const allowedFolders = [
    ...new Set(
      technologies.flatMap(
        technology => TECHNOLOGY_FOLDERS[technology] || []
      )
    )
  ]

  const scanDirectory = async (currentPath: string): Promise<void> => {
    try {
      const items = await readdir(currentPath, {
        withFileTypes: true
      })

      for (const item of items) {
        if (!item.isDirectory()) continue

        if (
          item.name === '.git' ||
          item.name === '.svn'
        ) {
          continue
        }

        const itemPath = path.join(currentPath, item.name)

        if (allowedFolders.includes(item.name)) {
          const sizeBytes = await getFolderSize(itemPath)

          results.push({
            name: item.name,
            path: itemPath,
            sizeBytes
          })

          // Do not scan inside a cleanable folder
          continue
        }

        await scanDirectory(itemPath)
      }
    } catch (error) {
      console.error('Folder scan error:', currentPath, error)
    }
  }

  await scanDirectory(projectPath)

  return results
}

// Select multiple project folders
ipcMain.handle('select-folder', async () => {
  const result = await dialog.showOpenDialog({
    title: 'Select Multiple Project Folders',
    properties: ['openDirectory', 'multiSelections']
  })

  if (result.canceled) return []

  return result.filePaths
})

// Scan multiple project folders
ipcMain.handle('scan-project', async (_event, projectPaths: string[]) => {
  try {
    if (!Array.isArray(projectPaths) || projectPaths.length === 0) {
      throw new Error('No project folders selected')
    }

    lastScanResults.clear()

    const allResults = await Promise.all(
      projectPaths.map(async projectPath => {
        const rootPath = await realpath(projectPath)
        const results = await scanProject(rootPath)

        for (const item of results) {
          lastScanResults.set(path.resolve(item.path), {
            rootPath,
            folderName: item.name
          })
        }

        return results
      })
    )

    return allResults.flat()
  } catch (error) {
    lastScanResults.clear()

    console.error('Scan failed:', error)

    throw new Error(
      error instanceof Error
        ? error.message
        : 'Unable to scan selected project folders'
    )
  }
})

// Delete selected scanned folders safely
ipcMain.handle(
  'delete-selected-folders',
  async (_event, selectedPaths: string[]) => {
    try {
      if (!Array.isArray(selectedPaths) || selectedPaths.length === 0) {
        return {
          success: false,
          cancelled: false,
          deletedPaths: [],
          failedPaths: [],
          message: 'Please select folders to delete.'
        }
      }

      const validatedFolders: {
        folderPath: string
        rootPath: string
        folderName: string
      }[] = []

      for (const folderPath of selectedPaths) {
        if (typeof folderPath !== 'string') {
          throw new Error('Invalid folder path')
        }

        const resolvedPath = path.resolve(folderPath)
        const scannedFolder = lastScanResults.get(resolvedPath)

        if (!scannedFolder) {
          throw new Error(
            'Folder was not found in the latest scan. Please scan again.'
          )
        }

        const folderName = path.basename(resolvedPath)

        if (folderName !== scannedFolder.folderName) {
          throw new Error('Folder name validation failed')
        }

        const allowedNames = Object.values(TECHNOLOGY_FOLDERS).flat()

        if (!allowedNames.includes(folderName)) {
          throw new Error('Folder is not allowed for cleanup')
        }

        const folderInfo = await lstat(resolvedPath)

        if (!folderInfo.isDirectory() || folderInfo.isSymbolicLink()) {
          throw new Error('Selected folder is not a valid directory')
        }

        const actualFolderPath = await realpath(resolvedPath)
        const actualRootPath = await realpath(scannedFolder.rootPath)

        const relativePath = path.relative(
          actualRootPath,
          actualFolderPath
        )

        if (
          !relativePath ||
          relativePath === '..' ||
          relativePath.startsWith(`..${path.sep}`) ||
          path.isAbsolute(relativePath)
        ) {
          throw new Error('Folder is outside the selected project')
        }

        if (path.basename(actualFolderPath) !== folderName) {
          throw new Error('Folder safety validation failed')
        }

        validatedFolders.push({
          folderPath: resolvedPath,
          rootPath: scannedFolder.rootPath,
          folderName
        })
      }

      // Confirmation dialog
      const confirmation = await dialog.showMessageBox({
        type: 'warning',
        title: 'Confirm Folder Deletion',
        message: `Are you sure you want to delete ${validatedFolders.length} selected folder(s)?`,
        detail:
          'This action permanently deletes selected generated or dependency folders. Make sure you have no important files stored inside them.',
        buttons: ['Cancel', 'Delete Selected'],
        defaultId: 0,
        cancelId: 0,
        noLink: true
      })

      if (confirmation.response !== 1) {
        return {
          success: false,
          cancelled: true,
          deletedPaths: [],
          failedPaths: [],
          message: 'Deletion cancelled.'
        }
      }

      const deletedPaths: string[] = []
      const failedPaths: string[] = []

      // Delete folders and save MongoDB history
      for (const folder of validatedFolders) {
        try {
          const folderInfo = await lstat(folder.folderPath)

          if (
            !folderInfo.isDirectory() ||
            folderInfo.isSymbolicLink()
          ) {
            throw new Error('Folder is no longer a valid directory')
          }

          const actualFolderPath = await realpath(folder.folderPath)
          const actualRootPath = await realpath(folder.rootPath)

          const relativePath = path.relative(
            actualRootPath,
            actualFolderPath
          )

          if (
            !relativePath ||
            relativePath === '..' ||
            relativePath.startsWith(`..${path.sep}`) ||
            path.isAbsolute(relativePath) ||
            path.basename(actualFolderPath) !== folder.folderName
          ) {
            throw new Error('Folder safety validation failed')
          }

          // Calculate size before deletion
          const sizeBytes = await getFolderSize(folder.folderPath)

          // Permanently delete folder
          await rm(folder.folderPath, {
            recursive: true,
            force: false,
            maxRetries: 5,
            retryDelay: 1000
          })

          deletedPaths.push(folder.folderPath)

          lastScanResults.delete(path.resolve(folder.folderPath))

          // Save history in MongoDB
          try {
            const response = await fetch(
              `${BACKEND_URL}/api/cleanup-history`,
              {
                method: 'POST',
                headers: {
                  'Content-Type': 'application/json'
                },
                body: JSON.stringify({
                  projectName: path.basename(folder.rootPath),
                  folderName: folder.folderName,
                  folderPath: folder.folderPath,
                  sizeBytes
                })
              }
            )

            if (!response.ok) {
              const responseText = await response.text()

              console.error(
                'MongoDB history save failed:',
                response.status,
                responseText
              )
            } else {
              console.log(
                'Cleanup history saved:',
                folder.folderPath
              )
            }
          } catch (historyError) {
            console.error(
              'History API connection failed:',
              historyError
            )
          }
        } catch (error) {
          console.error('Delete failed:', folder.folderPath, error)
          failedPaths.push(folder.folderPath)
        }
      }

      return {
        success: failedPaths.length === 0,
        cancelled: false,
        deletedPaths,
        failedPaths,
        message:
          failedPaths.length === 0
            ? 'Selected folders deleted successfully.'
            : 'Some folders could not be deleted.'
      }
    } catch (error) {
      console.error('Safe deletion error:', error)

      return {
        success: false,
        cancelled: false,
        deletedPaths: [],
        failedPaths: selectedPaths,
        message:
          error instanceof Error
            ? error.message
            : 'Unable to delete selected folders.'
      }
    }
  }
)

// Create application window
function createWindow() {
  win = new BrowserWindow({
   icon: path.join(__dirname, '../public/electron-vite.svg'),
    webPreferences: {
      preload: path.join(__dirname, 'preload.mjs')
    }
  })

  win.webContents.on('did-finish-load', () => {
    win?.webContents.send(
      'main-process-message',
      new Date().toLocaleString()
    )
  })

  if (VITE_DEV_SERVER_URL) {
    win.loadURL(VITE_DEV_SERVER_URL)
  } else {
    win.loadFile(path.join(RENDERER_DIST, 'index.html'))
  }
}

// Close application
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit()
    win = null
  }
})

// Reopen application on macOS
app.on('activate', () => {
  if (BrowserWindow.getAllWindows().length === 0) {
    createWindow()
  }
})

// Start application
app.whenReady().then(createWindow)
