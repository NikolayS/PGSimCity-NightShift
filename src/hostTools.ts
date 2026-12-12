import type { Workstation } from './consoleCases'
import type { CustomBuiltin, BuiltinResult } from '@everruns/bashkit-wasm'
const fail = (stderr: string, exitCode = 1): BuiltinResult => ({ exitCode, stderr: stderr + '\n' })
// The PostgreSQL tools and the service manager are fixtures. Commands in
// this module never launch a process or connect to a host.
export function hostTools(w: Workstation): Record<string, CustomBuiltin> {
  const versions: Record<string, string> = {}
  for (const d of w.shell)
    if (d.command.endsWith(' --version')) versions[d.command.split(' ')[0]] = d.output
  const host = w.shellHost,
    down = !!w.offline || (host === 'green' && w.host === 'blue')
  const tools: Record<string, CustomBuiltin> = {
    systemctl: ({ argv: [op, unit, ...extra] }) => {
      if (!['is-active', 'status'].includes(op) || extra.length)
        return fail('Training host is read-only. Try systemctl status postgresql.')
      if (!/^(postgresql|patroni)(\.service)?$/.test(unit || ''))
        return fail('Unit ' + (unit || '') + ' could not be found.', 4)
      const state = down ? 'inactive' : 'active'
      return {
        stdout:
          op === 'is-active'
            ? state + '\n'
            : unit.replace(/\.service$/, '') +
              '.service on ' +
              host +
              '\n   Active: ' +
              state +
              (down ? ' (dead)' : ' (running)') +
              '\n',
        exitCode: down ? 3 : 0,
      }
    },
    patronictl: ({ argv }) => {
      if (argv.join(' ') !== 'list') return fail('Training host is read-only. Try patronictl list.')
      if (w.host === 'blue' && host === 'green')
        return 'Cluster: blue\nMember  Role    State\nblue    Leader  running\n\nGreen is stopped outside the active cluster.\n'
      if (w.host === 'green')
        return 'Cluster: green\nMember  Role    State\ngreen   Leader  running\n\nGreen is a logical subscriber of Blue.\n'
      return fail('No Patroni cluster configured for this training host.')
    },
  }
  for (const [name, version] of Object.entries(versions))
    tools[name] = ({ argv }) => {
      if (['--version', '-V'].includes(argv[0])) return version + '\n'
      if (name !== 'pg_createsubscriber')
        return fail(name + ': only --version is modeled here. Use the station for operations.')
      const hint = 'pg_createsubscriber: hint: Try "pg_createsubscriber --help" for more information.'
      const error = (s: string) => fail('pg_createsubscriber: ' + s + '\n' + hint)
      if (['--help', '-?'].includes(argv[0]))
        return 'pg_createsubscriber · training host\nUsage: pg_createsubscriber -D DATADIR -P CONNSTR -d DBNAME [-p PORT] --dry-run\n  -V, --version   print version\n  --dry-run       check the matched standby without converting it\nConversion is available at the desk only.\n'
      // --version is checked before getopt_long. The abbreviated spelling
      // reaches its option handler instead, which in PG18 reports only the hint.
      if (argv[0] === '--versio') return fail(hint)
      const args = new Map<string, string>()
      for (let i = 0; i < argv.length; i++) {
        const arg = argv[i]
        if (arg === '--dry-run') {
          args.set(arg, '1')
          continue
        }
        if (!['-D', '-p', '-P', '-d'].includes(arg)) {
          if (arg.startsWith('--')) return error('unrecognized option \x60' + arg + "'")
          if (arg.startsWith('-')) return error('invalid option -- ' + arg[1])
          return error('too many command-line arguments (first is "' + arg + '")')
        }
        if (!argv[i + 1]) return error('option requires an argument -- ' + arg[1])
        if (args.has(arg)) return fail('This rehearsal supports one value per option.')
        args.set(arg, argv[++i])
      }
      if (!args.has('-D')) return error('error: no subscriber data directory specified')
      if (!args.has('-P')) return error('error: no publisher connection string specified')
      if (!args.has('--dry-run'))
        return fail('Training host is read-only. Use --dry-run. Conversion requires a desk decision.')
      if (!w.shell.some((d) => d.preview?.op === 'preflight'))
        return fail('Match a physical standby and freeze DDL at the desk before this rehearsal.')
      if (
        args.get('-D') !== '/data/green' ||
        args.get('-p') !== '5433' ||
        args.get('-P') !== 'host=blue dbname=tickets' ||
        args.get('-d') !== 'tickets'
      )
        return fail(
          'These arguments are outside the Green rehearsal. Use the Dry run check for its connection settings.',
        )
      return 'Rehearsal passed · Green remains a physical standby.\n'
    }
  return tools
}
