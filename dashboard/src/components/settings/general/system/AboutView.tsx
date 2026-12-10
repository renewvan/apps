import { MAP_CREDITS, creditLinkLabel } from '@renewvan/core/map'
import { dashboardVersion } from '@/version'
import { Card } from '../../shared/ChoiceRow'
import { DetailList, DetailRow, LinkRow } from '../../shared/DetailList'
import type { SettingsSubView } from '../../views'

function Quiet({ children }: { children: string }) {
  return <p className="text-muted px-1 text-sm">{children}</p>
}

/**
 * Settings › Advanced › About, as the mobile app's: the app, its version, licence and source, and
 * the way to the data credits. No update check: a new dashboard comes with a hub deploy. Read-only.
 */
export function AboutView({ onOpen }: { onOpen: (view: SettingsSubView) => void }) {
  return (
    <div className="flex flex-col gap-4">
      <DetailList label="About">
        <DetailRow label="App" value="Renewvan" />
        <DetailRow label="Version" value={`v${dashboardVersion}`} />
        <DetailRow label="Licence" value="MIT" />
        <LinkRow label="Data credits" onOpen={() => onOpen('credits')} />
        <DetailRow label="Source" value="github.com/renewvan/apps" />
      </DetailList>
      <Quiet>
        The van&apos;s dashboard. The mobile app reads the same bus, shows the same van and sends
        the same commands.
      </Quiet>
    </div>
  )
}

/** Settings › About › Data credits: the map's, shared with the mobile app through core. */
export function CreditsView() {
  return (
    <Card divided>
      <ul aria-label="Data credits" className="divide-border divide-y">
        {MAP_CREDITS.map((credit) => (
          <li key={credit.name} className="flex flex-col gap-0.5 px-3.5 py-3 has-[a]:pb-0">
            <span className="text-sm font-medium">{credit.name}</span>
            <span className="text-muted text-xs">{credit.licence}</span>
            {credit.url !== undefined && (
              <a
                href={credit.url}
                target="_blank"
                rel="noopener noreferrer"
                className="text-accent inline-flex min-h-11 items-center self-start text-xs underline"
              >
                {creditLinkLabel(credit.url)}
              </a>
            )}
          </li>
        ))}
      </ul>
    </Card>
  )
}
