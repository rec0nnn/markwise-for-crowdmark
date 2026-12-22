import { render } from 'preact';
import { App } from './App';
import '../shared/ui/tokens.css';
import '../shared/ui/components.css';
import './popup.css';

render(<App />, document.getElementById('app')!);
