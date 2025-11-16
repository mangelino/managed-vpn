import { useState } from 'react'
import { Button } from './ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card'
import { Play, Square, Download } from 'lucide-react'
import * as api from '../api'

interface ControlPanelProps {
  onLog: (message: string, detail?: any) => void
  onConfigReceived: (config: string | null) => void
}

export function ControlPanel({ onLog, onConfigReceived }: ControlPanelProps) {
  const [loading, setLoading] = useState(false)

  const handleStart = async () => {
    setLoading(true)
    try {
      const response = await api.startInstance()
      onLog('Start instance request completed', response)
    } catch (error) {
      onLog(`Error starting instance: ${(error as Error).message}`)
    } finally {
      setLoading(false)
    }
  }

  const handleStop = async () => {
    setLoading(true)
    try {
      const response = await api.stopInstance()
      onLog('Stop instance request completed', response)
    } catch (error) {
      onLog(`Error stopping instance: ${(error as Error).message}`)
    } finally {
      setLoading(false)
    }
  }

  const handleGetConfig = async () => {
    setLoading(true)
    try {
      const response = await api.getConfig()
      onLog('Get config request completed', response)
      onConfigReceived(response.peerConfig ?? null)
    } catch (error) {
      onLog(`Error getting config: ${(error as Error).message}`)
      onConfigReceived(null)
    } finally {
      setLoading(false)
    }
  }

  return (
    <Card>
      <CardHeader>
       
        
      </CardHeader>
      <CardContent>
        <div className="flex flex-wrap gap-3">
          <Button 
            onClick={handleStart} 
            disabled={loading}
            className="gap-2"
          >
            <Play className="h-4 w-4" />
            Start Instance
          </Button>
          <Button 
            onClick={handleStop} 
            disabled={loading}
            variant="destructive"
            className="gap-2"
          >
            <Square className="h-4 w-4" />
            Stop Instance
          </Button>
          <Button 
            onClick={handleGetConfig} 
            disabled={loading}
            variant="secondary"
            className="gap-2"
          >
            <Download className="h-4 w-4" />
            Fetch Config
          </Button>
        </div>
      </CardContent>
    </Card>
  )
}
