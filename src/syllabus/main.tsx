import { render } from 'preact';
import { SyllabusPage } from './SyllabusPage';
import '../shared/ui/tokens.css';
import '../shared/ui/components.css';
import '../popup/grades/grades.css';
import './syllabus.css';

render(<SyllabusPage />, document.getElementById('app')!);
