import { useState } from 'react'
import { Authenticator } from '@aws-amplify/ui-react'
import '@aws-amplify/ui-react/styles.css'
import { ControlPanel } from './components/ControlPanel'
import { ConfigDisplay } from './components/ConfigDisplay'
import { ActivityLog } from './components/ActivityLog'
import { Button } from './components/ui/button'
import { LogOut } from 'lucide-react'
import * as api from './api'

function App() {
  const [peerConfig, setPeerConfig] = useState<string | null>(null)
  const [logs, setLogs] = useState<string[]>([])
  const [isInstanceOn, setIsInstanceOn] = useState(false)

  const addLog = (message: string, detail?: any) => {
    const timestamp = new Date().toLocaleTimeString()
    let logEntry = `[${timestamp}] ${message}`
    if (detail) {
      const formatted = typeof detail === 'string' ? detail : JSON.stringify(detail, null, 2)
      logEntry += `\n${formatted}`
    }
    setLogs(prev => [logEntry, ...prev])
  }

  const handleFetchConfig = async () => {
    try {
      const response = await api.getConfig()
      addLog('Get config request completed', response)
      
      // Check if the config is PENDING or not a valid QR code
      const config = response.peerConfig
      if (config && config !== 'PENDING') {
        setPeerConfig(config)
      } else {
        addLog('Configuration is still pending, please try again in a moment')
        setPeerConfig(null)
      }
    } catch (error) {
      addLog(`Error getting config: ${(error as Error).message}`)
      setPeerConfig(null)
    }
  }

  return (
    <Authenticator>
      {({ signOut, user }) => (
        <div className="min-h-screen bg-background">
          <div className="container mx-auto px-4 py-8 max-w-5xl">
            <header className="mb-8 flex justify-between items-start">
              <div>
                <h1 className="text-4xl font-bold text-foreground">Massi VPNs Italy</h1>
                <p className="text-muted-foreground mt-2">Manage your WireGuard VPN instance</p>
                <p className="text-sm text-muted-foreground mt-1">
                  Signed in as: {user?.signInDetails?.loginId || user?.username}
                </p>
              </div>
              <Button onClick={signOut} variant="outline" className="gap-2">
                <LogOut className="h-4 w-4" />
                Sign Out
              </Button>
            </header>

            <div className="space-y-6">
              <ControlPanel 
                onLog={addLog}
                onConfigReceived={setPeerConfig}
                onInstanceStateChange={setIsInstanceOn}
              />
              
              <ConfigDisplay 
                peerConfig={peerConfig}
                onFetchConfig={handleFetchConfig}
                isInstanceOn={isInstanceOn}
              />
              
              <ActivityLog logs={logs} />
            </div>
          </div>
        </div>
      )}
    </Authenticator>
  )
}

export default App
