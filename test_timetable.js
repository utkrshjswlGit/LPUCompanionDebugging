const timetableData = `<div title='C:CSE326&#13;V:34-406&#13;T:03:00 PM-04:00 PM&#13;F:DR. xyz' class='w-schedule__event-wrapper'>`; 
const blocks = timetableData.match(/title=['"][^>]+?['"]\s*class=['"]w-schedule__event-wrapper['"]/gi) || [];
let count = 0;
for (const block of blocks) {
  if (block.includes('CSE326')) {
    count++;
  }
}
console.log(count);
