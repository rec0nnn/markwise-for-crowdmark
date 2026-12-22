import { render } from 'preact';
import { SyllabusPage } from './SyllabusPage';
import '../popup/grades/grades.css';
import './syllabus.css';

render(<SyllabusPage />, document.getElementById('app')!);
