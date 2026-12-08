import { useState } from 'react';
import { ArrowRight, Trash2, X } from 'lucide-react';
import { parseQuantity, quantityInputValue } from '../../lib/quantity';
import type { RequestCreate, RequestPriority } from '../../lib/types';

type CartLine = {
  material_code: string;
  description: string;
  stock: number;
  default_unit: string;
  unit_code: string;
  unit_description: string;
  conversion_result: string;
  conversion_operation: 'M' | 'D';
  conversion_coefficient: number;
  quantity: number;
};
type Props = { leader: string; sector: string; cart: CartLine[]; onChange: (next: CartLine[]) => void; onSubmit: (payload: RequestCreate) => Promise<void> };
const localDate = () => { const now = new Date(); return new Date(now.getTime() - now.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const today = localDate();
const quantityLabel = (value: number) => value.toLocaleString('pt-BR', { maximumFractionDigits: 4 });

function toDefaultUnit(quantity: number, item: CartLine): number {
  const raw = item.conversion_operation === 'M'
    ? quantity * item.conversion_coefficient
    : quantity / item.conversion_coefficient;
  return Math.round((raw + Number.EPSILON) * 10_000) / 10_000;
}

export default function CartPage({ leader, sector, cart, onChange, onSubmit }: Props) {
  const [leaderName, setLeaderName] = useState(leader);
  const [requestedDate, setRequestedDate] = useState(today);
  const [priority, setPriority] = useState<RequestPriority>(2);
  const [instructions, setInstructions] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [quantityDrafts, setQuantityDrafts] = useState<Record<string, string>>({});
  const [offHoursNotice, setOffHoursNotice] = useState<{ message: string; nextOpen: Date } | null>(null);
  const [pendingRequest, setPendingRequest] = useState<RequestCreate | null>(null);
  const hasStockWarning = cart.some((item) => toDefaultUnit(item.quantity, item) > item.stock);

  function formatNextWarehouseWindow(nextOpen: Date) {
    return new Intl.DateTimeFormat('pt-BR', {
      // day: '2-digit',
      // month: '2-digit',
      // year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    }).format(nextOpen);
  }

  function getOffHoursNotice() {
    const now = new Date();
    const minutes = now.getHours() * 60 + now.getMinutes();
    const openWindows = [
      { start: 7 * 60, end: 10 * 60 },
      { start: 13 * 60, end: 15 * 60 },
    ];
    const isOpen = openWindows.some(({ start, end }) => minutes >= start && minutes < end);
    if (isOpen) return null;

    const nextOpen = new Date(now);
    const nextOpenDay = new Date(now);
    if (minutes < 7 * 60) {
      nextOpen.setHours(7, 0, 0, 0);
    } else if (minutes < 10 * 60) {
      nextOpen.setHours(7, 0, 0, 0);
    } else if (minutes < 13 * 60) {
      nextOpen.setHours(13, 0, 0, 0);
    } else if (minutes < 15 * 60) {
      nextOpen.setHours(13, 0, 0, 0);
    } else {
      nextOpenDay.setDate(nextOpenDay.getDate() + 1);
      nextOpenDay.setHours(7, 0, 0, 0);
      return {
        message: 'No momento o almoxarifado está fora do horário de funcionamento',
        nextOpen: nextOpenDay,
      };
    }

    return {
      message: 'No momento o almoxarifado está fora do horário de funcionamento',
      nextOpen,
    };
  }

  async function sendRequest(payload: RequestCreate) {
    setSaving(true);
    setError('');
    try {
      await onSubmit(payload);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Não foi possível enviar a requisição.');
    } finally {
      setSaving(false);
    }
  }

  async function submit() {
    if (!cart.length) return setError('O carrinho está vazio. Adicione itens antes de enviar.');
    if (!leaderName.trim()) return setError('Informe o nome do líder solicitante / responsável.');
    if (!requestedDate || requestedDate > today) return setError('Informe uma data válida que não seja futura.');
    const quantities = cart.map((item) => {
      const key = `${item.material_code}:${item.unit_code}`;
      return parseQuantity(quantityDrafts[key] ?? quantityInputValue(item.quantity));
    });
    if (quantities.some((quantity) => quantity === null || quantity <= 0)) {
      return setError('Informe quantidades positivas com até quatro casas decimais.');
    }
    const requestItems = cart.flatMap((item, index) => {
      const quantity = quantities[index];
      return quantity === null ? [] : [{ material_code: item.material_code, quantity, unit_code: item.unit_code }];
    });

    const payload: RequestCreate = {
      leader_name: leaderName.trim(),
      requested_date: requestedDate,
      priority,
      delivery_instructions: instructions.trim(),
      items: requestItems,
    };

    const notice = getOffHoursNotice();
    if (notice) {
      setPendingRequest(payload);
      setOffHoursNotice(notice);
      return;
    }

    await sendRequest(payload);
  }

  return <section>
    <div className="page-heading"><div><span className="eyebrow">NOVA SOLICITAÇÃO</span><h1>Minha requisição</h1><p>Revise os produtos, informe a entrega e envie ao Almoxarifado.</p></div><span className="stock-label">{cart.length} {cart.length === 1 ? 'item' : 'itens'}</span></div>
    {error && <div className="notice notice-error" role="alert">{error}</div>}
    {offHoursNotice && (
      <div className="dialog-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) { setOffHoursNotice(null); setPendingRequest(null); } }}>
        <article className="dialog" role="dialog" aria-modal="true" aria-labelledby="warehouse-hours-title">
          <header className="dialog-header">
            <div>
              <span className="eyebrow">AVISO</span>
              <h2 id="warehouse-hours-title">Almoxarifado fora do horário</h2>
            </div>
            <button className="icon-button" type="button" onClick={() => { setOffHoursNotice(null); setPendingRequest(null); }} aria-label="Fechar aviso"><X size={18} /></button>
          </header>
          <div className="dialog-body">
            <p style={{ margin: 0, lineHeight: 1.6 }}>{offHoursNotice.message}</p>
            <p style={{ margin: '12px 0 0', lineHeight: 1.5 }}><strong>Próximo horário de atividade:</strong> {formatNextWarehouseWindow(offHoursNotice.nextOpen)} - 15:00 </p>
          </div>
          <footer className="dialog-footer">
            <button className="button button-quiet" type="button" onClick={() => { setOffHoursNotice(null); setPendingRequest(null); }}>Fechar</button>
            <button className="button button-primary" type="button" onClick={async () => {
              if (!pendingRequest) {
                setOffHoursNotice(null);
                return;
              }
              const payload = pendingRequest;
              setOffHoursNotice(null);
              setPendingRequest(null);
              await sendRequest(payload);
            }}>Continuar mesmo assim</button>
          </footer>
        </article>
      </div>
    )}
    <div className="cart-summary"><div className="panel">
      {cart.length === 0 ? <div className="empty-state"><strong>Nenhum produto no carrinho</strong><p>Volte ao catálogo para selecionar os itens.</p></div> : cart.map((item) => {
        const lineKey = `${item.material_code}:${item.unit_code}`;
        const quantity = parseQuantity(quantityDrafts[lineKey] ?? '') ?? item.quantity;
        const converted = toDefaultUnit(quantity, item);
        const conversionInverse = item.conversion_operation === 'D'
          ? item.conversion_coefficient
          : 1 / item.conversion_coefficient;
        return <div className="cart-line" key={lineKey}>
          <div>
            <strong>{item.description}</strong>
            <small>{item.material_code} · unidade escolhida {item.unit_code} ({item.unit_description})</small>
            <small>Saldo ERP {quantityLabel(item.stock)} {item.default_unit}</small>
            {item.unit_code !== item.default_unit && <>
              <small>{item.conversion_result || `1 ${item.unit_code} ${item.conversion_operation === 'M' ? '×' : '÷'} ${quantityLabel(item.conversion_coefficient)} ${item.default_unit}`}</small>
              <small>1 {item.default_unit} = {quantityLabel(conversionInverse)} {item.unit_code}</small>
            </>}
            {converted > item.stock && <small className="notice-inline" style={{ display: 'inline-block', marginTop: 5 }}>Equivalente estimado acima do saldo ERP; sujeito à conferência</small>}
          </div>
          <span className="stock-label">{quantityLabel(quantity)} {item.unit_code}</span>
          <input className="cart-qty" type="text" inputMode="decimal" aria-label={`Quantidade de ${item.material_code} em ${item.unit_code}`} value={quantityDrafts[lineKey] ?? quantityInputValue(item.quantity)} onChange={(event) => {
            const raw = event.target.value;
            setQuantityDrafts((drafts) => ({ ...drafts, [lineKey]: raw }));
            const amount = parseQuantity(raw);
            if (amount !== null && amount >= 0) {
              onChange(cart.map((line) => line.material_code === item.material_code && line.unit_code === item.unit_code ? { ...line, quantity: amount } : line));
            }
            setError('');
          }} onBlur={() => {
            const raw = quantityDrafts[lineKey];
            if (raw === undefined) return;
            const amount = parseQuantity(raw);
            if (amount === null || amount < 0) setError('Use até quatro casas decimais para a quantidade.');
            setQuantityDrafts((drafts) => {
              const nextDrafts = { ...drafts };
              delete nextDrafts[lineKey];
              return nextDrafts;
            });
          }} />
          <button className="icon-remove" aria-label={`Remover ${item.material_code} em ${item.unit_code}`} onClick={() => onChange(cart.filter((line) => !(line.material_code === item.material_code && line.unit_code === item.unit_code)))}><Trash2 size={17} /></button>
        </div>;
      })}
      {cart.length > 0 && <div style={{ display: 'flex', justifyContent: 'flex-end', padding: '12px 15px' }}><button className="text-button" onClick={() => onChange([])}>Esvaziar carrinho</button></div>}
    </div>
    <aside className="panel panel-pad"><span className="eyebrow">DADOS DA REQUISIÇÃO</span>
      <div className="form-field" style={{ marginTop: 17 }}><label htmlFor="request-leader">Líder solicitante / responsável</label><input id="request-leader" value={leaderName} maxLength={120} required onChange={(event) => { setLeaderName(event.target.value); setError(''); }} /></div>
      <div className="form-field"><label>Setor</label><input value={sector} readOnly /></div>
      <div className="form-field"><label htmlFor="requested-date">Data da requisição</label><input id="requested-date" type="date" max={today} value={requestedDate} onChange={(event) => setRequestedDate(event.target.value)} /></div>
      <div className="form-field"><label htmlFor="request-priority">Prioridade</label><select id="request-priority" value={priority} onChange={(event) => setPriority(Number(event.target.value) as RequestPriority)}><option value={1}>Urgente</option><option value={2}>Alta</option><option value={3}>Normal</option><option value={4}>Baixa</option></select><small className="field-help">Pedidos mais prioritários aparecem primeiro no atendimento.</small></div>
      <div className="form-field"><label htmlFor="delivery-instructions">Observações</label><textarea id="delivery-instructions" value={instructions} onChange={(event) => setInstructions(event.target.value)} /></div>
      <button className="button button-primary full-width" onClick={() => void submit()} disabled={saving}>{saving ? 'Registrando...' : 'Enviar requisição'} <ArrowRight size={16} /></button>
      {hasStockWarning && <p className="stock-label" style={{ marginBottom: 0 }}>O saldo será conferido novamente antes da baixa no ERP.</p>}
    </aside></div>
  </section>;
}
