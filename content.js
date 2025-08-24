// Paramount+ Spoiler Blocker Content Script

(function() {
    'use strict';

    // Configuration
    const WATCH_THRESHOLD = 40; // Don't blur if progress > 40%
    const CHECK_INTERVAL = 1000; // Check for new elements every second
    
    // Track processed elements to avoid duplicate processing
    const processedElements = new WeakSet();
    
    function hasProgressBarOrPlayButton(element) {
        // Look for progress bar or play button in multiple possible containers
        const possibleContainers = [
            // Current element
            element,
            // Direct parent
            element.parentElement,
            // Episode containers (closer first)
            element.closest('[data-testid*="episode"]'),
            element.closest('.episode'),
            element.closest('[class*="episode"]'),
            // Info wrapper (if we're in a description, look for sibling thumb)
            element.closest('.info-wrapper'),
            // Go up further to find episode containers
            element.parentElement?.closest('[data-testid*="episode"]'),
            element.parentElement?.closest('.episode'),
            element.parentElement?.closest('[class*="episode"]'),
            // Look for siblings of parent containers
            element.parentElement?.parentElement,
            element.parentElement?.parentElement?.parentElement
        ].filter(Boolean); // Remove null/undefined values
        
        for (const container of possibleContainers) {
            // Check for progress bar by class and data attribute
            const progressBar = container.querySelector?.('.progress-bar[data-percentage]');
            if (progressBar) {
                console.log('Found progress bar in container:', container.className);
                return { hasProgress: true, hasPlay: false };
            }
            
            // Alternative: look for progress bar by ID pattern
            const progressBarById = container.querySelector?.('[id*="progress-bar"][data-percentage]');
            if (progressBarById) {
                console.log('Found progress bar by ID in container:', container.className);
                return { hasProgress: true, hasPlay: false };
            }
            
            // Check for play button (indicates unwatched episode)
            const playButton = container.querySelector?.('.play.label, .play.label.circle-sm');
            if (playButton) {
                console.log('Found play button in container:', container.className);
                return { hasProgress: false, hasPlay: true };
            }
        }
        
        console.log('No progress bar or play button found in any container for element:', element.className);
        return { hasProgress: false, hasPlay: false };
    }
    
    function getProgressPercentage(element) {
        // Look for progress bar in the current episode container
        const episodeContainer = element.closest('[data-testid*="episode"]') || 
                                element.closest('.episode') || 
                                element.closest('[class*="episode"]') ||
                                element.parentElement;
        
        if (!episodeContainer) return 0;
        
        // Find progress bar by class and data attribute
        const progressBar = episodeContainer.querySelector('.progress-bar[data-percentage]');
        
        if (progressBar) {
            const percentage = parseFloat(progressBar.getAttribute('data-percentage')) || 0;
            console.log('Found progress bar with percentage:', percentage);
            return percentage;
        }
        
        // Alternative: look for progress bar by ID pattern
        const progressBarById = episodeContainer.querySelector('[id*="progress-bar"][data-percentage]');
        if (progressBarById) {
            const percentage = parseFloat(progressBarById.getAttribute('data-percentage')) || 0;
            console.log('Found progress bar by ID with percentage:', percentage);
            return percentage;
        }
        
        return 0;
    }
    
    function shouldBlurElement(element) {
        // For description-wrapper elements, check the sibling thumb-wrapper for progress
        if (element.classList.contains('description-wrapper')) {
            console.log('Description wrapper found - checking sibling thumb-wrapper for progress');
            
            // Find the sibling thumb-wrapper in the same episode container
            const parentContainer = element.closest('a') || element.parentElement;
            const siblingThumb = parentContainer?.querySelector('.thumb-wrapper');
            
            if (!siblingThumb) {
                console.log('No sibling thumb-wrapper found - not blurring description');
                return false;
            }
            
            // Check the sibling thumb for progress/play button
            const { hasProgress, hasPlay } = hasProgressBarOrPlayButton(siblingThumb);
            
            // If sibling thumb has neither progress bar nor play button, it's not an episode
            if (!hasProgress && !hasPlay) {
                console.log('Sibling thumb has no progress bar or play button - not blurring description');
                return false;
            }
            
            // If sibling thumb has a play button but no progress bar, it's unwatched (0% progress)
            if (!hasProgress && hasPlay) {
                console.log('Sibling thumb has play button with no progress bar - blurring description (unwatched episode)');
                return true;
            }
            
            // If sibling thumb has a progress bar, check the percentage
            if (hasProgress) {
                const progress = getProgressPercentage(siblingThumb);
                const shouldBlur = progress <= WATCH_THRESHOLD;
                console.log(`Sibling thumb has progress bar: ${progress}% - ${shouldBlur ? 'blurring' : 'not blurring'} description`);
                return shouldBlur;
            }
        }
        
        // For thumb-wrapper elements, check for progress/play button
        if (element.classList.contains('thumb-wrapper')) {
            const { hasProgress, hasPlay } = hasProgressBarOrPlayButton(element);
            
            // If it has neither progress bar nor play button, it's not an episode
            if (!hasProgress && !hasPlay) {
                console.log('No progress bar or play button found - skipping blur (not an episode)');
                return false;
            }
            
            // If it has a play button but no progress bar, it's unwatched (0% progress)
            if (!hasProgress && hasPlay) {
                console.log('Found play button with no progress bar - blurring (unwatched episode)');
                return true;
            }
            
            // If it has a progress bar, check the percentage
            if (hasProgress) {
                const progress = getProgressPercentage(element);
                const shouldBlur = progress <= WATCH_THRESHOLD;
                console.log(`Found progress bar: ${progress}% - ${shouldBlur ? 'blurring' : 'not blurring'}`);
                return shouldBlur;
            }
        }
        
        return false;
    }
    
    function blurElement(element, className) {
        if (processedElements.has(element)) return;
        
        console.log(`Processing element with class: ${element.className}`);
        
        // Only process if element has the exact class we're targeting
        if (!element.classList.contains('thumb-wrapper') && 
            !element.classList.contains('description-wrapper')) {
            console.log(`Skipping element - doesn't have target classes`);
            return;
        }
        
        // Never blur meta-wrapper, title elements, airdate info, etc.
        if (element.classList.contains('meta-wrapper') || 
            element.classList.contains('title-shorten') ||
            element.classList.contains('meta-airday')) {
            console.log(`Skipping ${className} - contains title/meta information`);
            return;
        }
        
        const shouldBlur = shouldBlurElement(element);
        
        if (shouldBlur) {
            console.log(`Blurring ${className} element - progress below threshold`);
            // ONLY blur the specific element, not any parent containers
            element.classList.add('spoiler-blur');
        } else {
            console.log(`Not blurring ${className} element - progress above threshold`);
            // Remove blur if it was previously applied
            element.classList.remove('spoiler-blur');
        }
        
        processedElements.add(element);
        
        // Re-check this element periodically as progress might update
        setTimeout(() => {
            processedElements.delete(element);
        }, 5000);
    }
    
    function processElements() {
        // Target specific elements: thumb-wrapper and description-wrapper (including limited-text variations)
        const thumbElements = document.querySelectorAll('.thumb-wrapper');
        const descriptionElements = document.querySelectorAll('.description-wrapper');
        
        console.log('Found elements:', {
            thumbs: thumbElements.length,
            descriptions: descriptionElements.length
        });
        
        // Debug: log the first few description elements
        if (descriptionElements.length > 0) {
            console.log('First description element classes:', descriptionElements[0].className);
            console.log('First description element content:', descriptionElements[0].textContent);
        }
        
        thumbElements.forEach(element => {
            blurElement(element, 'thumb-wrapper');
        });
        
        descriptionElements.forEach(element => {
            blurElement(element, 'description-wrapper');
        });
        
        console.log(`Processed ${thumbElements.length} thumb-wrapper and ${descriptionElements.length} description-wrapper elements`);
    }
    
    // Initial processing
    processElements();
    
    // Set up periodic checking for dynamically loaded content
    const intervalId = setInterval(processElements, CHECK_INTERVAL);
    
    // Set up MutationObserver for immediate detection of new elements
    const observer = new MutationObserver((mutations) => {
        let shouldProcess = false;
        
        mutations.forEach((mutation) => {
            if (mutation.type === 'childList' && mutation.addedNodes.length > 0) {
                // Check if any added nodes contain our target elements
                mutation.addedNodes.forEach((node) => {
                    if (node.nodeType === Node.ELEMENT_NODE) {
                        if (node.querySelector && 
                            (node.querySelector('.thumb-wrapper') || 
                             node.querySelector('.description-wrapper') ||
                             node.classList.contains('thumb-wrapper') ||
                             node.classList.contains('description-wrapper'))) {
                            shouldProcess = true;
                        }
                    }
                });
            }
            
            // Also check for data-percentage attribute changes
            if (mutation.type === 'attributes' && 
                mutation.attributeName === 'data-percentage') {
                shouldProcess = true;
            }
        });
        
        if (shouldProcess) {
            setTimeout(processElements, 100); // Small delay to ensure DOM is ready
        }
    });
    
    // Start observing
    observer.observe(document.body, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['data-percentage']
    });
    
    // Clean up on page unload
    window.addEventListener('beforeunload', () => {
        clearInterval(intervalId);
        observer.disconnect();
    });
    
    // Add keyboard shortcut to toggle extension (Ctrl+Shift+S)
    document.addEventListener('keydown', (e) => {
        if (e.ctrlKey && e.shiftKey && e.key === 'S') {
            e.preventDefault();
            
            // Toggle all blurred elements
            const blurredElements = document.querySelectorAll('.spoiler-blur');
            const isEnabled = blurredElements.length > 0;
            
            if (isEnabled) {
                // Disable: remove all blur classes - but only from thumb-wrapper and description-wrapper elements
                document.querySelectorAll('.thumb-wrapper.spoiler-blur, [class*="description-wrapper"].spoiler-blur').forEach(el => {
                    el.classList.remove('spoiler-blur');
                });
                console.log('Spoiler blocker disabled');
            } else {
                // Re-enable: process all elements again
                processElements();
                console.log('Spoiler blocker enabled');
            }
        }
    });
    
    console.log('Paramount+ Spoiler Blocker loaded successfully');
})();