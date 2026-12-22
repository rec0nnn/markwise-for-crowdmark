import { render } from 'preact';
import { StudyPage } from './StudyPage';
import '../shared/ui/tokens.css';
import '../shared/ui/components.css';
import './study.css';

render(<StudyPage />, document.getElementById('app')!);
