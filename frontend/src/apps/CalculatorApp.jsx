import React, { useState, useEffect, useCallback } from 'react';
import './CalculatorApp.css';

const BUTTONS = [
  ['C', '±', '%', '÷'],
  ['7', '8', '9', '×'],
  ['4', '5', '6', '−'],
  ['1', '2', '3', '+'],
  ['0', '.', '⌫', '='],
];

export default function CalculatorApp() {
  const [display, setDisplay] = useState('0');
  const [expr, setExpr] = useState('');
  const [prevVal, setPrevVal] = useState(null);
  const [op, setOp] = useState(null);
  const [newNum, setNewNum] = useState(true);
  const [history, setHistory] = useState([]);

  const calculate = useCallback((a, b, operator) => {
    switch (operator) {
      case '+': return a + b;
      case '−': return a - b;
      case '×': return a * b;
      case '÷': return b !== 0 ? a / b : 'Error';
      default: return b;
    }
  }, []);

  const fmt = (n) => {
    if (n === 'Error') return 'Error';
    const s = parseFloat(n.toPrecision(12)).toString();
    return s.length > 12 ? parseFloat(n).toExponential(6) : s;
  };

  const press = useCallback((btn) => {
    if (btn === 'C') {
      setDisplay('0'); setExpr(''); setPrevVal(null); setOp(null); setNewNum(true);
    } else if (btn === '±') {
      setDisplay(d => fmt(-parseFloat(d)));
    } else if (btn === '%') {
      setDisplay(d => fmt(parseFloat(d) / 100));
    } else if (btn === '⌫') {
      setDisplay(d => d.length > 1 ? d.slice(0, -1) : '0');
    } else if (['+', '−', '×', '÷'].includes(btn)) {
      const cur = parseFloat(display);
      if (op && !newNum) {
        const result = calculate(prevVal, cur, op);
        setDisplay(fmt(result));
        setPrevVal(result);
      } else {
        setPrevVal(cur);
      }
      setOp(btn);
      setExpr(display + ' ' + btn);
      setNewNum(true);
    } else if (btn === '=') {
      if (op && prevVal !== null) {
        const cur = parseFloat(display);
        const result = calculate(prevVal, cur, op);
        const line = `${fmt(prevVal)} ${op} ${fmt(cur)} = ${fmt(result)}`;
        setHistory(h => [line, ...h].slice(0, 10));
        setDisplay(fmt(result));
        setExpr(line);
        setPrevVal(null); setOp(null); setNewNum(true);
      }
    } else {
      // digit or dot
      if (btn === '.' && display.includes('.') && !newNum) return;
      if (newNum) {
        setDisplay(btn === '.' ? '0.' : btn);
        setNewNum(false);
      } else {
        setDisplay(d => d === '0' && btn !== '.' ? btn : d + btn);
      }
    }
  }, [display, op, prevVal, newNum, calculate]);

  useEffect(() => {
    const handler = (e) => {
      const keyMap = {
        '0':'0','1':'1','2':'2','3':'3','4':'4','5':'5','6':'6','7':'7','8':'8','9':'9',
        '.':'.', 'Enter':'=', '=':'=', '+':'+', '-':'−', '*':'×', '/':'÷',
        'Backspace':'⌫', 'Escape':'C', '%':'%',
      };
      if (keyMap[e.key]) { e.preventDefault(); press(keyMap[e.key]); }
    };
    window.addEventListener('keydown', handler);
    return () => window.removeEventListener('keydown', handler);
  }, [press]);

  const isOp = (b) => ['+', '−', '×', '÷'].includes(b);

  return (
    <div className="calc-app">
      <div className="calc-display">
        <div className="calc-expr">{expr || '\u00a0'}</div>
        <div className="calc-main">{display}</div>
      </div>
      {history.length > 0 && (
        <div className="calc-history">
          {history.map((h, i) => <div key={i} className="calc-hist-item">{h}</div>)}
        </div>
      )}
      <div className="calc-grid">
        {BUTTONS.flat().map((btn, i) => (
          <button
            key={i}
            className={`calc-btn ${isOp(btn) || btn === '=' ? 'op' : ''} ${btn === '=' ? 'equals' : ''} ${btn === '0' ? 'zero' : ''} ${btn === 'C' ? 'clear' : ''}`}
            onClick={() => press(btn)}
          >
            {btn}
          </button>
        ))}
      </div>
    </div>
  );
}
