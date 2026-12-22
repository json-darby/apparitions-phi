// A practice screen opened from the day plan carries ?plan=1, so its last page goes on to the plan's next step.
// Opened from anywhere else it ends at home, the path.

export const planLink = (to: string) => `${to}${to.includes('?') ? '&' : '?'}plan=1`;
