import { useId } from 'react'

interface ResearchHeaderProps {
  selectedProject: string
  onSelectProject: (projectId: string) => void
  projectOptions: readonly { id: string; name: string }[]
}

export function ResearchHeader({ selectedProject, onSelectProject, projectOptions }: ResearchHeaderProps) {
  const projectSelectId = useId()
  return (
    <header className="office-reporting-page-head">
      <div>
        <h1>Đối soát mô hình AI &amp; Thực địa</h1>
        <p>Đối soát số đo thực tế và số đo AI theo RS01–RS06, MET-12</p>
      </div>
      <div className="grid min-w-0 max-w-full gap-1 text-xs">
        <label htmlFor={projectSelectId}>Dự án</label>
        <select
          id={projectSelectId}
          value={selectedProject}
          onChange={event => onSelectProject(event.target.value)}
          className="rg-field max-w-full"
          disabled={!projectOptions.length}
        >
          {!selectedProject && <option value="" disabled>Chọn dự án</option>}
          {projectOptions.map(project => <option key={project.id} value={project.id}>{project.name}</option>)}
        </select>
      </div>
    </header>
  )
}
