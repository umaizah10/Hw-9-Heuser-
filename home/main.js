/**
 * My Digital World - Interactive Home Script
 * CS CRP Homework 9
 */

document.addEventListener('DOMContentLoaded', () => {
  console.log('🚀 My Digital World - Flask Backend Active');

  // Select all portal cards
  const cards = document.querySelectorAll('.portal-card');

  // Subtle interactive hover tilt on desktop devices
  if (window.matchMedia('(pointer: fine)').matches) {
    cards.forEach(card => {
      card.addEventListener('mousemove', (e) => {
        const rect = card.getBoundingClientRect();
        const x = e.clientX - rect.left; // mouse X inside card
        const y = e.clientY - rect.top;  // mouse Y inside card
        
        const centerX = rect.width / 2;
        const centerY = rect.height / 2;
        
        const rotateX = ((y - centerY) / centerY) * -4;
        const rotateY = ((x - centerX) / centerX) * 4;

        card.style.transform = `perspective(1000px) rotateX(${rotateX}deg) rotateY(${rotateY}deg) translateY(-6px)`;
      });

      card.addEventListener('mouseleave', () => {
        card.style.transform = '';
      });
    });
  }
});
