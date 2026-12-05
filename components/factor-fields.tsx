export function FactorFields({ factor, onChange }: { factor: string; onChange: (value: string) => void }) {
  return <><label className="login-label">Como deseja confirmar?
    <select className="login-input" value={factor} onChange={e => onChange(e.target.value)}>
      <option value="totp">Aplicativo autenticador</option><option value="backup">Código de recuperação</option>
    </select></label>
    <label className="login-label">{factor === 'backup' ? 'Código de recuperação' : 'Código de seis dígitos'}
      <input key={factor} name="code" className="login-input" autoComplete="one-time-code" required
        inputMode={factor === 'backup' ? 'text' : 'numeric'} pattern={factor === 'backup' ? '[a-zA-Z0-9]{5}-[a-zA-Z0-9]{5}' : '[0-9]{6}'} />
    </label></>;
}
