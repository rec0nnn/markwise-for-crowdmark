import { render } from 'preact';
import { Options } from './Options';
import '../shared/ui/tokens.css';
import '../shared/ui/components.css';
import './options.css';

render(<Options />, document.getElementById('app')!);
