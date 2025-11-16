import { useState } from 'react'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card'
import { ScrollText, ChevronDown, ChevronUp } from 'lucide-react'

interface ActivityLogProps {
  logs: string[]
}

export function ActivityLog({ logs }: ActivityLogProps) {
  const [isCollapsed, setIsCollapsed] = useState(true)

  return (
    <Card>
      <CardHeader>
        <div className="flex items-start justify-between">
          <div className="grow">
            <CardTitle>Activity Log</CardTitle>
            <CardDescription>
              Recent API calls and responses
            </CardDescription>
          </div>
          
          <button
            onClick={() => setIsCollapsed(!isCollapsed)}
            className="text-muted-foreground hover:text-foreground transition-colors !bg-transparent !border-none p-0 m-0 cursor-pointer outline-none focus:outline-none active:outline-none grow-0 w-6"
            style={{ background: 'transparent', border: 'none' }}
            aria-label={isCollapsed ? 'Expand activity log' : 'Collapse activity log'}
          >
            {isCollapsed ? (
              <ChevronDown className="h-5 w-5" />
            ) : (
              <ChevronUp className="h-5 w-5" />
            )}
          </button>
        </div>
      </CardHeader>
      {!isCollapsed && (
        <CardContent>
          {logs.length > 0 ? (
            <pre className="bg-muted rounded-lg p-4 max-h-80 overflow-y-auto text-sm font-mono whitespace-pre-wrap">
              {logs.join('\n\n')}
            </pre>
          ) : (
            <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
              <ScrollText className="h-16 w-16 mb-4 opacity-50" />
              <p>No activity yet</p>
              <p className="text-sm">Actions will appear here</p>
            </div>
          )}
        </CardContent>
      )}
    </Card>
  )
}
