import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react'
import { newRequestKey, playerPost } from '../lib/api/player'
import './colour-game.css'

type ColourMode = '1m' | '3m' | '5m'
type ColourResult = { mode: ColourMode; periodNumber: string; number: number; colours: string[]; big: boolean; seedHash?: string }
type LocalWager = { selection: string; amount: number; idempotencyKey: string }
type LocalRound = {
  mode: ColourMode
  periodNumber: string
  endsAt: string
  bets: LocalWager[]
  settlement?: { mode: ColourMode; periodNumber: string; bets: LocalWager[] }
  error?: string
}
type LocalBetRecord = { id: string; mode: ColourMode; periodNumber: string; amount: string; payout: string; status: string; selection: string }
const modes = [{id:'1m',label:'1 Min'},{id:'3m',label:'3 Min'},{id:'5m',label:'5 Min'}] as const
const colourOf = (n:number) => n===0?'violet':n===5?'violet':n%2?'green':'red'
const numberBg = (n:number) => n===0?'linear-gradient(135deg,#ef4444 0 50%,#8b5cf6 50%)':n===5?'linear-gradient(135deg,#10b981 0 50%,#8b5cf6 50%)':n%2?'linear-gradient(145deg,#34d399,#047857)':'linear-gradient(145deg,#fb7185,#be123c)'
const pkr = (n:number) => n.toLocaleString('en-PK',{minimumFractionDigits:2,maximumFractionDigits:2})
function readStorage<T>(key:string,fallback:T):T{try{return JSON.parse(sessionStorage.getItem(key)||'null') as T??fallback}catch{return fallback}}
function localPeriod(mode:ColourMode,now:number){
  const length=mode==='1m'?60_000:mode==='3m'?180_000:300_000
  const startsAt=Math.floor(now/length)*length
  const date=new Date(startsAt)
  const midnight=Date.UTC(date.getUTCFullYear(),date.getUTCMonth(),date.getUTCDate())
  const day=[date.getUTCFullYear().toString().padStart(4,'0'),String(date.getUTCMonth()+1).padStart(2,'0'),String(date.getUTCDate()).padStart(2,'0')].join('')
  const index=Math.floor((startsAt-midnight)/length)
  const endsAt=startsAt+length
  return {periodNumber:`${day}${mode[0]}${String(index).padStart(4,'0')}`,endsAt,locksAt:endsAt-5000}
}

export function ColourGame({ token, currency, userId, balance, onBack, onSettledBalance, onResult }: { token:string; currency:string; userId?:string; balance?:string; onBack:()=>void; onSettledBalance:(balance:string)=>void; onResult:(won:boolean)=>void }) {
  const [mode,setMode]=useState<ColourMode>('1m'),[selection,setSelection]=useState('green')
  const [amount,setAmount]=useState('100'),[now,setNow]=useState(()=>Date.now()),[notice,setNotice]=useState(''),[busy,setBusy]=useState(false)
  const storageKey='pulse-colour-rounds:'+(userId||'player')
  const resultsKey='pulse-colour-results:'+(userId||'player')
  const betsKey='pulse-colour-bets:'+(userId||'player')
  const [localRounds,setLocalRounds]=useState<Record<string,LocalRound>>(()=>{try{const saved=JSON.parse(sessionStorage.getItem(storageKey)||'{}');return saved&&typeof saved==='object'&&!Array.isArray(saved)?saved as Record<string,LocalRound>:{}}catch{return {}}})
  const [localResults,setLocalResults]=useState<ColourResult[]>(()=>readStorage<ColourResult[]>(resultsKey,[]))
  const [betHistory,setBetHistory]=useState<LocalBetRecord[]>(()=>readStorage<LocalBetRecord[]>(betsKey,[]))
  const [revealed,setRevealed]=useState<ColourResult|null>(null)
  const [tab,setTab]=useState<'history'|'bets'>('history')
  const settling=useRef(new Set<string>())
  const localRoundsRef=useRef(localRounds)
  const localResultsRef=useRef(localResults)
  const betHistoryRef=useRef(betHistory)
  const revealTimer=useRef<number|null>(null)
  const saveRounds=useCallback((next:Record<string,LocalRound>)=>{localRoundsRef.current=next;sessionStorage.setItem(storageKey,JSON.stringify(next));setLocalRounds(next)},[storageKey])
  const saveResults=useCallback((next:ColourResult[])=>{localResultsRef.current=next;sessionStorage.setItem(resultsKey,JSON.stringify(next));setLocalResults(next)},[resultsKey])
  const saveBetHistory=useCallback((next:LocalBetRecord[])=>{betHistoryRef.current=next;sessionStorage.setItem(betsKey,JSON.stringify(next));setBetHistory(next)},[betsKey])
  useEffect(()=>{const clock=window.setInterval(()=>setNow(Date.now()),1000);return()=>clearInterval(clock)},[])
  useEffect(()=>()=>{if(revealTimer.current!==null)window.clearTimeout(revealTimer.current)},[])
  const current=localPeriod(mode,now)
  const remaining=Math.max(0,Math.ceil((current.endsAt-now)/1000))
  const locked=now>=current.locksAt
  const recent=localResults.filter(result=>result.mode===mode).slice(0,20)
  const localWagers=Object.values(localRounds).filter(round=>round.mode===mode).flatMap(round=>round.bets.map(b=>({id:b.idempotencyKey,amount:b.amount,payout:'0.00',status:round.error?'settlement failed':'pending',choice:{selection:b.selection}})))
  const allBets=[...localWagers,...betHistory.filter(bet=>bet.mode===mode).map(bet=>({...bet,choice:{selection:bet.selection}}))]
  const settleLocalRound=useCallback(async(key:string,round:LocalRound)=>{
    if(settling.current.has(key))return
    settling.current.add(key)
    const body=round.settlement??{mode:round.mode,periodNumber:round.periodNumber,bets:round.bets}
    const pendingRound={...round,settlement:body,error:undefined}
    saveRounds({...localRoundsRef.current,[key]:pendingRound})
    setBusy(true);setNotice('')
    try{
      const receipt=await playerPost<{
        periodNumber:string; number:number; colours:string[]; big:boolean; seedHash:string
        newBalance:string
        bets:Array<{betId:string;selection:string;amount:string;payout:string;status:string}>
      }>('/games/colour-prediction/settle',token,body)
      const remaining={...localRoundsRef.current}
      delete remaining[key]
      saveRounds(remaining)
      const result:ColourResult={mode:round.mode,periodNumber:receipt.periodNumber,number:receipt.number,colours:receipt.colours,big:receipt.big,seedHash:receipt.seedHash}
      saveResults([result,...localResultsRef.current.filter(item=>item.periodNumber!==result.periodNumber||item.mode!==result.mode)].slice(0,60))
      const settledBets=receipt.bets.map(bet=>({id:bet.betId,mode:round.mode,periodNumber:round.periodNumber,amount:bet.amount,payout:bet.payout,status:bet.status,selection:bet.selection}))
      saveBetHistory([...settledBets,...betHistoryRef.current.filter(item=>!settledBets.some(bet=>bet.id===item.id))].slice(0,100))
      setRevealed(result)
      if(revealTimer.current!==null)window.clearTimeout(revealTimer.current)
      revealTimer.current=window.setTimeout(()=>setRevealed(current=>current?.mode===result.mode&&current.periodNumber===result.periodNumber?null:current),2200)
      setNotice('Period '+round.periodNumber+' settled.')
      onSettledBalance(receipt.newBalance)
      for(const bet of receipt.bets)onResult(bet.status==='won')
    }catch(e){
      saveRounds({...localRoundsRef.current,[key]:{...pendingRound,error:e instanceof Error?e.message:'Unable to settle this period.'}})
      setNotice(e instanceof Error?e.message:'Unable to settle this period.')
    }finally{settling.current.delete(key);setBusy(false)}
  },[onResult,onSettledBalance,saveBetHistory,saveResults,saveRounds,token])
  useEffect(()=>{
    for(const [key,round] of Object.entries(localRounds)){
      if(Date.parse(round.endsAt)>now||round.error||settling.current.has(key))continue
      void settleLocalRound(key,round)
    }
  },[now,localRounds,settleLocalRound])
  function retrySettlement(key:string){const round=localRounds[key];if(round)void settleLocalRound(key,{...round,error:undefined})}
  async function submit(e:FormEvent){e.preventDefault();if(locked||busy)return;const stake=Number(amount);if(!Number.isFinite(stake)||stake<10||stake>20000){setNotice('Bet must be between PKR 10 and PKR 20,000.');return}const available=Number((balance??'').replaceAll(',',''));const pendingTotal=Object.values(localRoundsRef.current).flatMap(round=>round.bets).reduce((sum,bet)=>sum+bet.amount,0);if(Number.isFinite(available)&&pendingTotal+stake>available){setNotice('Pending bets exceed your available balance.');return}const key=mode+':'+current.periodNumber;const round=localRoundsRef.current[key]??{mode,periodNumber:current.periodNumber,endsAt:new Date(current.endsAt).toISOString(),bets:[]};if(round.bets.length>=20){setNotice('Maximum 20 bets per period.');return}const wager={selection,amount:Math.round(stake*100)/100,idempotencyKey:newRequestKey()};saveRounds({...localRoundsRef.current,[key]:{...round,bets:[...round.bets,wager]}});setNotice('Bet added for period '+current.periodNumber+'; it will be settled when the period ends.')}
  return <div className="cp-room">
    <div className="cp-content">
      <div className="cp-modes">{modes.map(m=><button type="button" key={m.id} className={mode===m.id?'selected':''} onClick={()=>{setMode(m.id);setNotice('')}}>{m.label}</button>)}</div>
      <section className="cp-period"><div className="cp-period-top"><div><small>Period</small><b>{current.periodNumber}</b></div><div className="cp-count"><small>Draw in</small><b className={locked?'closed':''}>{`${String(Math.floor(remaining/60)).padStart(2,'0')}:${String(remaining%60).padStart(2,'0')}`}</b></div></div>
        <div className="cp-hash"><small>Round mode</small><code>Local timer · result returned on settlement</code></div></section>
      <section className="cp-recent"><div className="cp-recent-balls">{recent.length?recent.map(r=><span key={r.periodNumber} className={colourOf(r.number)}>{r.number}</span>):<small>No results in this session yet</small>}</div><div className="cp-recent-summary"><small>Big {recent.filter(r=>r.big).length} · Small {recent.filter(r=>!r.big).length}</small><small>Green {recent.filter(r=>r.colours.includes('green')).length} · Red {recent.filter(r=>r.colours.includes('red')).length} · Violet {recent.filter(r=>r.colours.includes('violet')).length}</small></div></section>
      <section className={'cp-draw '+(locked?'is-locked':'')}><div className="cp-colour-choices">{['green','violet','red'].map(v=><button type="button" key={v} className={`${v} ${selection===v?'active':''}`} onClick={()=>setSelection(v)}><span>{v}</span><small>{v==='violet'?'4.5×':'2×'}</small></button>)}</div>
        <div className="cp-number-grid">{Array.from({length:10},(_,n)=><button type="button" key={n} aria-pressed={selection===String(n)} className={(selection===String(n)?'selected ':'')+colourOf(n)} style={{background:numberBg(n)}} onClick={()=>setSelection(String(n))}><span>{n}</span><small>9×</small></button>)}</div>
        <div className="cp-size-choices">{['big','small'].map(v=><button type="button" key={v} className={selection===v?'active':''} onClick={()=>setSelection(v)}><span>{v}</span><small>1.96×</small></button>)}</div>
        {revealed&&<div className="cp-result-reveal" key={revealed.periodNumber}><small>Round result</small><strong style={{background:numberBg(revealed.number)}}>{revealed.number}</strong><b>{revealed.big?'Big':'Small'} · {revealed.colours.join(' + ')}</b></div>}
        {locked&&<div className="cp-lock"><small>Betting closed</small><b>{Math.max(0,Math.ceil((current.endsAt-now)/1000))}</b><span>Settling this local round</span></div>}
      </section>
      <form className="cp-bet" onSubmit={e=>void submit(e)}><div className="cp-bet-summary"><span>{selection.toUpperCase()}</span><b>{currency} {pkr(Number(amount)||0)}</b></div>
        <div className="cp-amount-row"><label>Bet amount<input type="number" min="10" max="20000" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)} /></label><div>{[10,100,1000,10000].map(n=><button type="button" key={n} className={Number(amount)===n?'active':''} onClick={()=>setAmount(String(n))}>{n>=1000?`${n/1000}k`:n}</button>)}</div></div>
        {notice&&<p className="cp-notice" role="status">{notice}</p>}
        {Object.entries(localRounds).filter(([,round])=>round.error).map(([key,round])=><button type="button" className="cp-submit" key={key} disabled={busy} onClick={()=>retrySettlement(key)}>Retry settlement · {round.periodNumber}</button>)}
        <button className="cp-submit" disabled={busy||locked}>{busy?'Processing…':locked?'Betting closed':`Add bet · ${currency} ${pkr(Number(amount)||0)}`}</button>
      </form>
      <section className="cp-history"><div className="cp-history-tabs"><button type="button" className={tab==='history'?'active':''} onClick={()=>setTab('history')}>Game history</button><button type="button" className={tab==='bets'?'active':''} onClick={()=>setTab('bets')}>My bets</button></div>
        {tab==='history'?recent.map(r=><div className="cp-history-row" key={r.periodNumber}><div><code>{r.periodNumber}</code><small>{r.big?'Big':'Small'} · {r.colours.join(' · ')}</small></div><strong style={{background:numberBg(r.number)}}>{r.number}</strong></div>):allBets.map(b=><div className="cp-history-row" key={b.id}><div><b>{b.choice?.selection ?? 'Bet'}</b><small>{b.status}</small></div><span>{currency} {pkr(Number(b.amount))} · {currency} {pkr(Number(b.payout??0))}</span></div>)}
        {tab==='history'&&!recent.length&&<p className="cp-empty">No settled periods yet</p>}{tab==='bets'&&!allBets.length&&<p className="cp-empty">No bets in this mode</p>}
      </section>
      <button className="cp-back" type="button" onClick={onBack}>Back to games</button>
    </div>
  </div>
}
