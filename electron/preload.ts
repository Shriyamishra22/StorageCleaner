
import { ipcRenderer, contextBridge } from 'electron'

contextBridge.exposeInMainWorld('electronAPI', {
  selectFolder: () => ipcRenderer.invoke('select-folder'),

  scanProject: (
    projectPaths: string[],
    technology?: string
  ) =>
    ipcRenderer.invoke(
      'scan-project',
      projectPaths,
      technology
    ),

  deleteSelectedFolders: (selectedPaths: string[]) =>
    ipcRenderer.invoke(
      'delete-selected-folders',
      selectedPaths
    )
})
