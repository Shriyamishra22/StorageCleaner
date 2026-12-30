
export {}

declare global {
  interface Window {
    electronAPI: {
      selectFolder: () => Promise<string[]>

      scanProject: (
        projectPaths: string[],
        technology?: string
      ) => Promise<
        {
          name: string
          path: string
          sizeBytes: number
        }[]
      >

      deleteSelectedFolders: (
        selectedPaths: string[]
      ) => Promise<{
        success: boolean
        cancelled: boolean
        deletedPaths: string[]
        failedPaths: string[]
        message: string
      }>
    }
  }
}
