import { useId } from 'react'

interface ResearchHeaderProps {
  isPM: boolean
  projectName?: string
  selectedProject: string
  onSelectProject: (projectId: string) => void
  projectOptions: readonly { id: string; name: string }[]
}

export function ResearchHeader({ isPM, projectName, selectedProject, onSelectProject, projectOptions }: ResearchHeaderProps) {
  const projectSelectId = useId()
  return (
    <header className="office-reporting-page-head">
      <div>
        <h1>{isPM ? 'Đối soát mô hình AI và thực địa' : 'Kiểm định RPT-09'}</h1>
        {projectName && <p>{projectName}</p>}
      </div>
      <div className="grid min-w-0 max-w-full gap-1 text-xs">
        <label htmlFor={projectSelectId}>Dự án</label>
        <select
          id={projectSelectId}
          value={selectedProject}
          onChange={event => onSelectProject(event.target.value)}
          className="ux-field max-w-full"
          disabled={!projectOptions.length}
        >
          {!selectedProject && <option value="" disabled>Chọn dự án</option>}
          {projectOptions.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
        </select>
      </div>
    </header>
  )
}
